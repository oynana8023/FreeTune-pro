# FreeTune 架构与关键约定（底子文档）

> 来源：对仓库代码的静态梳理。改动主链路前先读这一页。

## 分层

- `src/core/*`：业务核心，不依赖 React（播放、队列、取源、插件、下载、歌词、权限无关逻辑）。
- `src/ft/*`：新版 UI 层（组件、页面、token、主题、闸门、引导）。
- `src/native/*`：原生桥接（音频引擎、系统能力）。
- `android/`：Media3 引擎、前台服务、通知栏、下载服务、小部件。

## 播放链路（最脆的一段）

1. JS `SlotController`（`src/core/player/slots.ts`）维护 `current/next` 两个槽，每槽含 `slotId`（occurrence 号）、`cacheKey`（`platform+id+quality`）。
2. `setAudio` 把瘦 `AudioItem` 下发给原生；原生用 `ResolvingDataSource` 挂占位 URI，真正要读数据时回调 JS `#resolveSource` 取源。
3. 取源成功后原生回填，用 `slotId` 作为 `MediaItem` tag 精确归属后续事件（progress/error/transition）。
4. **认槽规则**：默认按 `cacheKey` 认（唯一的事实），单曲循环时 curr/next 同 cacheKey 才退回按 `slotId` 区分；两者都不命中才走“孤儿解析”（按原生回带的曲目自身解析，绝不拿当前槽顶包）。
5. 解析预算 15s（JS）、原生 latch 18s；失败后按 `userInitiated` 决定「停在本曲」还是「自动跳下一首」，两者提示文案不同。

## 后台保活

- `AudioEngine` 持有会话级 `PARTIAL_WAKE_LOCK` + `WIFI_MODE_FULL_HIGH_PERF`：出声时续锁，**想播但未出声（缓冲/拉源/出错重试）也每 4 分钟续一次**，只在暂停/停止时释放。
- 前台服务由 Media3 `MediaSessionService` 托管；通知渠道 ID 为 `default_channel_id`。
- 系统侧仍可能限制后台联网（电池优化/厂商策略）：后台连续 2 次取源失败 → 回前台弹电池优化闸门。

## 音源（全部由插件提供）

- **App 本体不含任何内置音源，也不按平台做拦截/预筛**：装上插件就能播，插件取到哪家就播哪家。
- 解析阶梯（`sourceResolver.resolve`）：本地文件 → 插件（原平台优先）→ 插件内同歌手同歌换源 → 无源。
  - 原平台能出直链就照播，不跳源、不打「换源」标；
  - 原平台出不了才在插件支持的其它平台里找**同一歌手、同一歌名**的版本，匹配不上宁可无源；
  - 全都没有 → `unavailable`，上层按策略：手点停住可重试，连播自动跳下一首。
- 取源对账用 `cacheKey` 为准（单曲循环才用 `slotId` 区分），避免 slotId 漂移认错槽。

## 文案

- `src/i18n`（旧，core/bootstrap 用，嵌套 key）与 `src/ft/i18n`（新 UI，扁平 key）并存。
- 旧表缺 key 时已兜底到新表（`translate.ts` 的 `resolve`），新增文案优先只写新表；两表最终应合并。

## 构建与发布

- CI `.github/workflows/build-apk.yml`：push 默认只出 arm64 release；手动 dispatch 可传 `abis`（如 `armeabi-v7a,arm64-v8a`）出全架构包。
- 签名：CI 从仓库 secrets 还原固定 keystore（`ANDROID_KEYSTORE_BASE64` 等），流水线内置证书指纹校验；未配置 secret 时回退 debug 签名，仅可本地验证，不可用于发版。
- `docs/` 大部分草稿被 `.gitignore` 排除，仅放行 `AGGREGATION.md / AUTHORING.md / COMPAT.md`（`concept-ui-guidelines.md` 为历史遗留跟踪文件）；架构约定以根目录本文件为准。
