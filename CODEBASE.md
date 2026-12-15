# 代码分区地图（改哪里 / 先看哪）

原则：App = 壳 + 协议；音源、评论、MV、榜单等一切网络接口都在**独立音源仓库**里。
本仓库（main 分支）**只放 App**；音源代码在同一个仓库的 `sources` 分支（`plugins/*.js` + `plugins/manifest.json`）。
**改接口只动 sources 分支的文件，不重新编译。**
只有“协议”“引擎调度”“页面如何展示能力”才在 App 里。

## 一、目录职责

| 路径 | 职责 | 改这里的场景 |
|---|---|---|
| `sources` 分支 `plugins/kugou-lite.js` | 夏风Pro 主包：酷狗主链路 | 接口失效、改解析、改返回字段 |
| `sources` 分支 `plugins/manifest.json` | 订阅清单（版本/文件名/sha256/能力） | 每次改插件后同步版本号与 sha256，App 在线更新 |
| `sources` 分支 `plugins/PROTOCOL.md` | 插件协议 | 新增能力方法、改返回结构 |
| `src/core/plugin/` | 插件加载、编译、能力矩阵（supportedMethods） | 新增协议方法、兼容旧方法名 |
| `src/core/player/sourceResolver.ts` | 播放取源顺序（本插件源 → 严格跨源 → 兜底） | 改播放优先级 |
| `src/ft/core/mv.ts` | MV 聚合与取链 | 改 MV 多源策略 |
| `src/ft/core/newReleases.ts` | 首页/新碟取数 | 改新碟数据来源 |
| `src/ft/pages/*` | 各页面 UI，只读能力矩阵决定显示与否 | 改交互/样式 |
| `src/ft/extensions/` | 扩展包安装/卸载/热更新/仓库导入 | 改安装流程 |
| `src/ft/i18n/languages/*.json` | 文案 | 新增/修正文案（改完同步 i18n.d.ts） |

## 二、按问题定位

| 现象 | 先查 |
|---|---|
| 某源榜单空 | 插件 `getTopLists/getTopListDetail`，注意详情必须返回 `musicList` |
| 详情页“什么都没有” | 插件详情返回结构是否 `{isEnd, musicList, playlistItem}` |
| 评论报错/串源 | 插件 `getMusicComments`，评论应按 `item.platform` 跟随播放源 |
| 播放没声音 | `sourceResolver.ts` 链路 + 插件 `getMediaSource` 返回值 |
| 某入口不该出现 | 插件是否多声明了方法；页面用 `supportedMethods.has(x)` 判定 |
| 插件不更新 | sources 分支 `plugins/manifest.json` 版本号是否提升 |

## 三、已知约束

- 一个 `platform` 只允许装一个版本；卸载会清源码+Cookie+变量
- 插件返回字段名必须与 `PROTOCOL.md` 完全一致，App 不做字段猜测
- 跨源播放只接受「歌名+歌手严格一致」，避免同名不同曲串台

## 来源判断铁律（2026-12-15 更新）

App 的 normalizer 会把每条的 `platform` 统一盖成插件标识（`kugou-lite`），所以**插件里不能拿 platform 判断来源**，只看 `id` 前缀和 `source`。

App 侧判定改成三层（`src/core/player/vendor.ts`），**不再「认不出就当酷狗」**：

1. **插件声明的 `idPrefixes`**（`definition.idPrefixes = { "kuwo": "kuwo" }`）：安装/加载后由 PluginManager 汇总灌进判定表，优先级最高；
2. **内置前缀表**：`qq/qq_song/qq_album` → QQ，`ne/ne_song/netease*/netease_album` → 网易云，`kugou/kugou_song/kugou-lite` → 酷狗，另有 `kuwo/migu/joox/baidu/spotify`；
3. **前缀本身就是厂商名**（`kuwo:123` → kuwo）；都不匹配返回 `undefined`，交给调用方按「未知来源」处理。

榜单详情、歌单详情、专辑详情、评论、跨源换源、厂商熔断都按这条走。违反这条的现象是「点进 QQ/网易云榜单或专辑是空列表/出错啦」「跨源时把真正的酷狗候选剔出候选池」。

**插件作者注意**：如果你的 id 前缀是自定义的（`xf_qq_song:` 之类），必须在插件里声明 `idPrefixes`，否则 App 认不出它属于哪家，快路径与熔断全部失效。

## 诊断与异常（P0）

- `src/core/diagnostics/index.ts`：span 记录、分层归属（L1~L5）、健康统计、人读摘要
- 打点位置：`src/core/plugin/methods.ts`（所有插件方法调用）、`src/core/player/sourceResolver.ts`（播放解析结果）
- `src/ft/core/crashGuard.ts`：上次会话是否异常退出（切后台才标记正常结束）
- 页面：设置 → 关于 → 运行日志（顶部「诊断概览」，菜单可「复制诊断摘要」）

排查口诀：先看归属标签——网络/源站/插件/软件，再点开单条看阶段与耗时。
