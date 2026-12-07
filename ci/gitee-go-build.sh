#!/usr/bin/env bash
# FreeTune 1.0.4.0 / Gitee Go 构建脚本
# 在 Gitee Go 的 build@gradle 构建机（JDK 17）上执行：
#   1. 准备 Android SDK（platform-tools / platforms / build-tools / NDK / CMake）
#   2. 安装 npm 依赖（npmmirror）
#   3. 产出 APK 到 dist/apk 并生成 SHA256SUMS
#
# 可用环境变量覆盖：
#   BUILD_TYPE=release|debug（默认 release）
#   REACT_NATIVE_ARCHITECTURES=arm64-v8a（默认全 ABI）
#   KEEP_UNIVERSAL=1（多 ABI 时是否保留 universal 包）
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BUILD_TYPE="${BUILD_TYPE:-release}"
# 每多一个 ABI 就多一份 CMake/clang 并发，8G 容器在 reanimated/skia 的 C++ 阶段
# 直接 OOMKilled(137)。默认只出真机主流 arm64-v8a；需要模拟器包时覆盖该变量再跑一次。
ABIS="${REACT_NATIVE_ARCHITECTURES:-arm64-v8a}"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/android-sdk}"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"

echo "==> Java: $(java -version 2>&1 | head -1)"
echo "==> Build type: $BUILD_TYPE   ABIs: $ABIS"

# ---------- 1. Android SDK ----------
# Gitee Go 预先在只读挂载点提供一套 SDK（/mnt/pipeline-tools/standard/android/sdk），
# 无法写入，因此：能写就补装缺的组件；不能写就探测已有版本并通过 FT_* 环境变量喂给 Gradle。
pick_max() { ls -1 "$1" 2>/dev/null | sort -V | tail -1; }

if [ ! -d "$ANDROID_HOME" ]; then
  for cand in "$HOME/android-sdk" "/mnt/pipeline-tools/standard/android/sdk"; do
    [ -d "$cand" ] && ANDROID_HOME="$cand" && break
  done
fi
export ANDROID_HOME ANDROID_SDK_ROOT="$ANDROID_HOME"
echo "==> ANDROID_HOME=$ANDROID_HOME"

# 平台：android-37.0 / android-37 / 其他，取最高
PLAT_DIR="$(ls -1 "$ANDROID_HOME/platforms" 2>/dev/null | sort -V | tail -1 || true)"
if [ -n "$PLAT_DIR" ]; then
  SDK_INT="$(echo "$PLAT_DIR" | sed -E 's/^android-//; s/\..*$//')"
  export FT_COMPILE_SDK="$SDK_INT"
  if [ "$SDK_INT" -ge 36 ] 2>/dev/null; then export FT_TARGET_SDK=36; else export FT_TARGET_SDK="$SDK_INT"; fi
  echo "==> platform=$PLAT_DIR -> compileSdk=$SDK_INT"
fi

BT_DIR="$(pick_max "$ANDROID_HOME/build-tools" || true)"
[ -n "$BT_DIR" ] && export FT_BUILD_TOOLS="$BT_DIR" && echo "==> build-tools=$BT_DIR"

NDK_DIR="$(pick_max "$ANDROID_HOME/ndk" || true)"
[ -n "$NDK_DIR" ] && export FT_NDK="$NDK_DIR" && echo "==> ndk=$NDK_DIR"

CMAKE_DIR="$(pick_max "$ANDROID_HOME/cmake" || true)"
[ -n "$CMAKE_DIR" ] && export FT_CMAKE="$CMAKE_DIR" && echo "==> cmake=$CMAKE_DIR"

# 只读 SDK 无法安装，缺 cmdline-tools 时不再尝试写入；本地可写环境才补装
if [ -w "$ANDROID_HOME" ] && [ ! -x "$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
  echo "==> 可写 SDK，安装 cmdline-tools"
  TOOLS_ZIP="$HOME/cmdline-tools.zip"
  for url in \
    "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip" \
    "https://mirrors.cloud.tencent.com/AndroidSDK/commandlinetools-linux-11076708_latest.zip"; do
    curl -fL --retry 3 --connect-timeout 20 -o "$TOOLS_ZIP" "$url" && break
  done
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  unzip -q -o "$TOOLS_ZIP" -d "$ANDROID_HOME/cmdline-tools"
  mv "$ANDROID_HOME/cmdline-tools/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
fi

# cmake 缺失时：只读 SDK 装不进组件，改用「可写 overlay + 符号链接」再补装 cmake
if [ -z "${CMAKE_DIR:-}" ]; then
  echo "==> SDK 内无 cmake，创建可写 overlay 并补装"
  ALT="$HOME/android-sdk"
  mkdir -p "$ALT"
  for d in platforms build-tools ndk platform-tools; do
    [ -e "$ALT/$d" ] || ln -sfn "$ANDROID_HOME/$d" "$ALT/$d"
  done
  rm -rf "$ALT/licenses" && cp -r "$ANDROID_HOME/licenses" "$ALT/licenses" 2>/dev/null || true

  if [ ! -x "$HOME/cmdline-tools/latest/bin/sdkmanager" ]; then
    TOOLS_ZIP="$HOME/cmdline-tools.zip"
    for url in \
      "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip" \
      "https://mirrors.cloud.tencent.com/AndroidSDK/commandlinetools-linux-11076708_latest.zip"; do
      curl -fL --retry 3 --connect-timeout 20 -o "$TOOLS_ZIP" "$url" && break
    done
    mkdir -p "$HOME/cmdline-tools"
    unzip -q -o "$TOOLS_ZIP" -d "$HOME/cmdline-tools"
    mv "$HOME/cmdline-tools/cmdline-tools" "$HOME/cmdline-tools/latest" 2>/dev/null || true
  fi

  SDKM="$HOME/cmdline-tools/latest/bin/sdkmanager"
  yes | "$SDKM" --sdk_root="$ALT" --licenses >/dev/null 2>&1 || true
  "$SDKM" --sdk_root="$ALT" "cmake;3.31.6" >/dev/null 2>&1 || \
  "$SDKM" --sdk_root="$ALT" "cmake;3.22.1" >/dev/null 2>&1 || true

  CMAKE_DIR="$(pick_max "$ALT/cmake" || true)"
  if [ -n "$CMAKE_DIR" ]; then
    export FT_CMAKE="$CMAKE_DIR"
    export ANDROID_HOME="$ALT" ANDROID_SDK_ROOT="$ALT"
    export PATH="$ANDROID_HOME/platform-tools:$PATH"
    echo "==> cmake=$CMAKE_DIR  ANDROID_HOME=$ANDROID_HOME"
  else
    echo "==> 警告：cmake 仍不可用，构建可能失败"
  fi
fi

# ---------- 2. node 依赖 ----------
# node：Gitee Go 镜像里 npm 不在 PATH，先探测再用镜像下载一份可移植 node
if ! command -v npm >/dev/null 2>&1; then
  for cand in /usr/local/node*/bin /usr/local/bin /opt/node*/bin $HOME/.nvm/versions/node/*/bin; do
    [ -x "$cand/npm" ] && export PATH="$cand:$PATH" && break
  done
fi
if ! command -v npm >/dev/null 2>&1; then
  NODE_VER="${NODE_VER:-20.19.0}"
  NODE_DIR="$HOME/node-v$NODE_VER-linux-x64"
  if [ ! -x "$NODE_DIR/bin/npm" ]; then
    echo "==> 下载 node $NODE_VER"
    TAR="$HOME/node.tar.xz"
    curl -fL --retry 3 --connect-timeout 20 -o "$TAR" \
      "https://registry.npmmirror.com/-/binary/node/v$NODE_VER/node-v$NODE_VER-linux-x64.tar.xz"
    tar -xf "$TAR" -C "$HOME"
  fi
  export PATH="$NODE_DIR/bin:$PATH"
fi
npm config set registry https://registry.npmmirror.com || true
echo "==> node $(node -v) / npm $(npm -v)"

echo "==> npm ci"
npm ci --ignore-scripts --registry=https://registry.npmmirror.com --no-audit --no-fund
# codegen 等需要执行的脚本单独补跑
npx --yes react-native config >/dev/null 2>&1 || true

# ---------- 3. 构建 ----------
cd "$ROOT_DIR/android"
# 容器内存有限：堆降到 3G、Kotlin 编译器走 in-process（不再起独立 daemon），
# 并限制 worker 数，避免配置/编译阶段被 OOMKilled。
GRADLE_OPTS="-Xmx1536m -XX:MaxMetaspaceSize=512m -XX:+UseSerialGC"
if [ "$BUILD_TYPE" = "release" ]; then
  TASK="assembleRelease"
else
  TASK="assembleDebug"
fi
echo "==> ./gradlew $TASK"
# 统一所有子模块 build-tools / NDK 版本（只读 SDK 无法让 AGP 自行下载）
INIT_SCRIPT="$ROOT_DIR/ci/force-sdk-versions.gradle"
# ninja 的 -j 取自 CPU 核数，4 核时 4 个 clang 并发是 OOM 主因；
# 用 taskset 把进程可见核数收到 2，clang/ninja 并发自动减半（不影响正确性，只慢一些）。
CPUSET=""
if command -v taskset >/dev/null 2>&1; then # skia 的 C++ 翻译单元极大（单个 TU 常驻 1.5G+），两路 clang 并发就会打满容器。
# 收到单核：ninja -j1 顺序编译，只慢不炸。
CPUSET="taskset -c 0"; fi

$CPUSET ./gradlew "$TASK" --no-daemon -I "$INIT_SCRIPT" \
  -Dorg.gradle.jvmargs="$GRADLE_OPTS" \
  -Dorg.gradle.workers.max=1 \
  -Pkotlin.compiler.execution.strategy=in-process \
  -Pkotlin.daemon.jvmargs="-Xmx1g" \
  -PreactNativeArchitectures="$ABIS"

# ---------- 4. 产物 ----------
OUT_DIR="$ROOT_DIR/dist/apk"
rm -rf "$OUT_DIR" && mkdir -p "$OUT_DIR"
VERSION="$(node -p "require('$ROOT_DIR/package.json').version")"
SRC_DIR="$ROOT_DIR/android/app/build/outputs/apk/$BUILD_TYPE"
shopt -s nullglob
for apk in "$SRC_DIR"/*.apk; do
  base="$(basename "$apk")"
  abi="${base#app-}"; abi="${abi%-universal.apk}"; abi="${abi%-$BUILD_TYPE.apk}"
  if [ "$abi" = "$base" ] || [ -z "$abi" ] || [ "$abi" = "universal" ]; then
    target="FreeTune-v${VERSION}-universal.apk"
  elif [ "$BUILD_TYPE" = "release" ]; then
    target="FreeTune-v${VERSION}-${abi}.apk"
  else
    target="FreeTune-v${VERSION}-${abi}-debug.apk"
  fi
  cp "$apk" "$OUT_DIR/$target"
done
if [ -z "$(ls -A "$OUT_DIR")" ]; then echo "!! 未产出 APK"; exit 1; fi

(cd "$OUT_DIR" && sha256sum ./*.apk > SHA256SUMS.txt)
echo "==> 产物:"
ls -lh "$OUT_DIR"
cat "$OUT_DIR/SHA256SUMS.txt"
