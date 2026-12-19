# FreeTune

Android 本地音乐播放器（React Native 0.88 新架构）。当前版本 **0.1.63**，处于真机迭代阶段。

## 这是什么

一套「**App 是壳，音源是插件**」的播放器：

- App 只做播放内核、界面、插件调度与协议，**不带任何音源源码、预置仓库地址或分发链接**；
- 音源、榜单、评论、MV、专辑、写真等一切网络接口都在**独立音源仓库**里（同仓库 `sources` 分支），
  改接口只改插件、不用重编 App；
- 用户贴一条仓库地址即可订阅音源，之后按版本号在线更新。

播放引擎、插件沙箱、歌单存储、配置中心、歌词解析、下载器等底层能力移植自开源项目
[MusicFree](https://github.com/maotoumao/MusicFree) `v1.0.0`（AGPL-3.0），界面与交互全部重画。

## 功能

**播放**

- 本地/在线统一播放队列，切歌预热、失败自动换源
- 取源五级链路：直连音源 → 同源换源 → 跨源严格同曲（歌名+歌手+时长门槛）→ 内嵌直链 → 相似曲（可关）
- 音质四档与自动降级；流类型识别（progressive / HLS），封面取色、通知栏与车机元数据
- 倍速、定时关闭、音效、悬浮歌词、歌词偏移（全局/单曲）
- 本地音乐扫描与标签读取，下载与传输调度（断点、并发、校验）

**浏览与内容**

- 搜索（按插件分栏）、榜单、新碟、推荐歌单、歌单/专辑/歌手详情
- 评论、MV、歌手写真；海报编辑器（真实视图截图）与歌词时间轴编辑器
- 收藏、播放历史、备份恢复（含插件与设置的完整快照）

**插件与账号**

- 订阅：贴 GitHub / Gitee 仓库地址（支持 `/tree/<分支>`），在线更新、校验 sha256
- 国内直连 GitHub 不通时自动走镜像竞速（直连 / 反向代理 / jsDelivr）
- 登录：任意插件，只要声明 `login: qr | cookie | oauth` 即可获得账号入口；多平台各登各的，互不覆盖
- 能力探测：页面按插件声明的方法显示或隐藏入口，不再写死平台

**界面**

- 暖阳色板，深浅两套主题，用户可改主色/背景/字号
- 横屏/竖屏两套排版，宽屏内容限宽
- 中文（简/繁）与英文三套文案，各 1,256 键

## 音源在哪里

音源不在本仓库的 `main` 分支，而在同一仓库的 **`sources` 分支**（`plugins/*.js` + `plugins/manifest.json`）：

```
订阅地址：https://github.com/oynana8023/FreeTune-pro/tree/sources
```

该分支自带 `check-sources` 流水线（契约校验 + 清单一致性），改插件不触发 App 构建。

## 技术栈

- React Native 0.88（New Architecture）+ React 19
- Kotlin 原生模块：音频引擎、通知栏按键、桌面歌词悬浮窗、封面取色、音轨标签读写、崩溃捕获
- MMKV 存储、Jotai 状态、Moti/Reanimated 动效

## 构建

```bash
npm ci
cd android && ./gradlew assembleRelease
# 产物：android/app/build/outputs/apk/release/
```

- 默认只编 `arm64-v8a`；多架构用 `-PreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86,x86_64`
- 签名：本地放 `android/keystore.properties` + `android/app/freetune-release.jks`（均不入库）；
  CI 从仓库 secrets 还原（`ANDROID_KEYSTORE_BASE64` / `ANDROID_KEYSTORE_PASSWORD` / `ANDROID_KEY_ALIAS` / `ANDROID_KEY_PASSWORD`）。
  未配置时回退 debug 签名，仅用于本地验证，**不可用于发版**。

## 校验

```bash
npm run check:version   # 版本号漂移守卫
npx tsc --noEmit        # 类型
npm test                # jest
npm run lint            # eslint
npm run depcruise       # 依赖分层
```

## 许可

继承上游协议（AGPL-3.0），见 `LICENSE`。
