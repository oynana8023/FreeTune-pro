# CONTRIBUTING · 参与 FreeTune 开发

App 本体只做「壳 + 协议 + 诊断」，音源能力全部在插件里。按下面分工，改动不会互相踩。

## 目录速览

```
src/core/            与 UI 无关的领域实现（插件管理、播放器、诊断、存储）
src/ft/              React Native 界面、页面、兼容层
src/compat/          旧 API 适配（插件管理、播放器、歌单）
sources 分支         音源插件与协议文档（kugou-lite.js、netease/、qq/、PROTOCOL.md、check-plugin.mjs）
scripts/             构建辅助脚本（App 这边只剩构建/版本守卫）
docs/                协议、架构、作者指南
```

## 提交前必须过三道

```bash
npx tsc --noEmit
npm run lint            # 若仓库脚本名为 lint；否则 npx eslint <改动文件>
npm run check:plugin -- plugins/kugou-lite.js
```

改了插件源码，还要同步：

- `plugins/kugou-lite.js` 的 `version`
- `plugins/manifest.json` 的 `version` 与 `sha256`（`sha256sum plugins/kugou-lite.js`）
- `src/ft/extensions/registry.ts` 内置包条目的 `version` / `sha256`（离线兜底用）

漏掉 `sha256` 的后果：在线更新会被完整性校验拒装，已装版本不受影响，但用户拿不到新版本。

## 改代码的边界

- **core 不得依赖 ft**：领域逻辑放 `src/core`，UI 只读快照/订阅。
- **插件不得依赖 App 内部模块**：插件只能 require `crypto-js` / `big-integer` / `axios`，App 会提供这三个。
- **来源判断只看 `id` / `rawId` / `source`**：`platform` 会被 App 统一改写，用它判厂商必错。
- **播放口径**：酷狗概念版首选，网易云兜底，跨源必须严格同曲（歌名 + 歌手一致，时长 ±2s）；QQ/咪咕不作播放源。
- **不让用户为改插件重装 App**：能力变更走 manifest 热更新，只有 App 自身逻辑才发版。

## 新增一个能力（示例：给某平台加评论）

1. 插件里实现 `getMusicComments(item, page)`，返回 `{ isEnd, data }`。
2. `vendors` 里对应平台 `comment: 1`。
3. `npm run check:plugin -- plugins/kugou-lite.js` 确认没有成对方法报错。
4. 真机：评论入口出现 → 有数据 → 切到无评论平台入口消失。
5. 更新 manifest 的 `version` + `sha256`，提交。

## 排查问题的顺序

1. 设置 → 关于 → 运行日志，看诊断概览：归属是 网络 / 源站 / 插件 / 软件。
2. 「复制诊断摘要」或「导出诊断包」，里面有一次播放的完整 span（阶段、耗时、错误码）。
3. 「插件体检」跑搜索/榜单/取链，定位是哪条链路断。
4. 仍定位不到，再抓 logcat（见 CODEBASE.md 的诊断章节）。

## 提交信息约定

```
feat(p0): 诊断中心持久化
fix(p1): 修正 vendor 判定误用 platform
docs(p5): 作者指南
```

括号里是路线图阶段（P-0 ~ P7），方便回溯。
