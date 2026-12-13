# 写一个 FreeTune 音源：保姆级教程

目标：30 分钟内做出一个能被 App 导入、搜索、播放的源。全程只需要一个 `.js` 文件和一个 GitHub/Gitee 仓库（可选）。

---

## 0. 先搞清楚 App 怎么看你

App 是空壳，只认「协议」：

- 你导出什么方法，App 才显示什么入口。没有 `getTopLists` 就不显示榜单，没有 `getMusicComments` 就不显示评论按钮。
- 你声明的 `vendors` 决定「哪个平台有这个能力」，比如 QQ 声明 `play: 0`，App 就不会用 QQ 当播放源。
- App 不内置任何厂商接口，也不会替你猜。所有网络请求都发生在你的插件里。

---

## 1. 最小可用骨架

```js
module.exports = {
  platform: "my-source",        // 唯一标识，装了/更新/卸载都按它
  version: "1.0.0",
  name: "我的音源",
  supportedSearchType: ["music"],

  async search(query, page = 1) {
    // 返回 { isEnd, data: [musicItem] }
  },

  async getMediaSource(musicItem) {
    // 返回 { url } 或字符串 url
  },
};
```

`musicItem` 至少要有：`id`、`title`、`artist`、`platform`。
`platform` 填你自己的标识，App 内部会统一改写，不要拿它判断来源。

复制 `plugins/examples/example-lite.js` 改是最快的方式。

---

## 2. 加能力（按需）

| 方法 | App 里对应入口 | 返回要点 |
| --- | --- | --- |
| `search(query, page)` | 搜索 | `{ isEnd, data }` |
| `getMediaSource(item, quality)` | 播放 | `{ url }`，链接可带 headers |
| `getLyric(item)` | 歌词 | `{ rawLrc }` |
| `getTopLists()` | 榜单分组 | `[{ title, data: [list] }]` |
| `getTopListDetail(list, page)` | 榜单详情 | `{ isEnd, musicList }`（不是 `data`） |
| `getMusicSheetInfo(sheet, page)` | 歌单详情 | `{ isEnd, musicList }` |
| `getAlbumInfo(album, page)` | 专辑详情 | `{ isEnd, musicList }` |
| `getMusicComments(item, page)` | 评论 | `{ isEnd, data }` |
| `getMusicMVs(item, page)` | MV 列表 | `{ isEnd, data }` |
| `getVideoUrl(video, quality)` | MV 播放 | `{ url }`（签名常 2 秒过期，别缓存） |

规则：

- 有 `getMusicMVs` 就必须有 `getVideoUrl`，否则列表点不动（校验器会报 error）。
- 榜单/歌单/专辑的详情统一用 `musicList` 字段，返回 `data` 会显示为空。
- 分页：`isEnd: true` 表示没有下一页。

---

## 3. 声明平台与能力（vendors，协议 v2）

```js
vendors: [
  { id: "kugou", name: "酷狗", priority: 1,
    abilities: { search:1, play:1, lyric:1, comment:1, mv:1, rank:1, sheet:1, album:1, artist:1, login:"qr" } },
  { id: "qq", name: "QQ音乐", priority: 3,
    abilities: { search:1, play:0, comment:0, mv:0, artist:0, rank:1, sheet:1 } },
]
```

- `1` 支持 / `0` 不支持；不写视为「未声明，按支持处理」（兼容 v1）。
- `login` 只能是 `qr` / `cookie` / `oauth` / `none`。
- 一个包聚合多个平台时，**曲目 id 必须带能区分厂商的前缀**（如 `ne_`、`qq`、`kugou-lite:`），App 和插件都靠它判来源。
- **绝对不能**用 `platform` 判来源：App 会把每条曲目的 platform 改成插件标识。

---

## 4. 需要登录的源

实现四个方法，App 才显示账号入口：

```js
async getAuthStatus() { return { loggedIn: false }; }
async loginQrCreate() { return { key, qrImage }; }     // 二维码登录
async loginQrPoll(key) { return { status: "success" }; } // waiting/scanned/success/failed
async logout() {}
```

不要把 token 写进返回值以外的地方；App 只负责展示和保存你自己的登录态（通过 `getAuthStatus` 反映）。

---

## 5. 报错要带归属

抛错时尽量带 `code`，App 诊断中心会按它分类，用户能看出是网络、源站还是插件的问题：

| code | 归属 | 含义 |
| --- | --- | --- |
| `PLUGIN_ERROR` | 插件 | 解析失败、字段缺失 |
| `EMPTY_DATA` | 源站 | 接口通了但没数据 |
| `AUTH_REQUIRED` | 源站 | 需要登录 / VIP |
| `RATE_LIMITED` | 源站 | 风控、验证码 |
| `NETWORK_ERROR` | 网络 | 超时、连接重置 |

```js
const err = new Error("需要登录");
err.code = "AUTH_REQUIRED";
throw err;
```

---

## 6. 发布与分发

三种方式都支持：

1. **单文件链接**：把 `.js` 放到 GitHub raw / Gitee raw / 任意 CDN，用户贴链接导入。
2. **订阅清单** `manifest.json`：

```json
{
  "schema": 2,
  "packages": [{
    "platform": "my-source",
    "name": "我的音源",
    "version": "1.0.0",
    "file": "my-source.js",
    "sha256": "…64 位十六进制…",
    "vendors": [ … ]
  }]
}
```

3. **仓库地址**：用户直接贴 `https://github.com/you/repo` 或 `https://gitee.com/you/repo`，App 会读 `plugins/manifest.json`（Gitee 依次试 `master` / `main`）。

也可以打 zip：解出所有 `.js` 逐个安装，单文件上限 4MB。

> `sha256` 是可选但推荐的：给了 App 会先校验再装，不匹配直接拒装并保留旧版本。
> 每次改完 `.js` 记得同步刷新 `version` 和 `sha256`。

---

## 7. 提交前自检

```bash
npm run check:plugin -- path/to/your-source.js
npm run check:plugin -- path/to/manifest.json
```

校验器会检查：有没有 `module.exports`、platform 是否合法、方法是否成对、vendors 结构、登录四方法是否完整、sha256 格式；LX 事件式源会被识别并提示「只能给酷狗曲目取链」。

装进 App 后再跑一次「设置 → 关于 → 运行日志 → 插件体检」，确认 搜索 / 榜单 / 取链 三条链路都过。

---

## 8. 常见坑

| 现象 | 原因 |
| --- | --- |
| 装完搜不到任何东西 | 没实现 `search`，或返回了 `data` 但字段名不对 |
| 榜单点进去「什么都没有」 | 详情返回 `data` 而不是 `musicList` |
| 播放全失败 | 取链返回空、链接过期、或需要登录 |
| 换了源却还是原平台的声音 | 曲目 id 没有厂商前缀，App 判不出归属 |
| 装完提示完整性校验失败 | manifest 的 `sha256` 没跟着更新 |
| MV 列表点不动 | 只写了 `getMusicMVs`，没写 `getVideoUrl` |
| 取链成功但一直转圈/超时 | 直链服务按 UA 拦请求：`getMediaSource` 要回 `headers: { "User-Agent": ... }` |
| 音质降级后切歌很慢 | 多档音质串行试错，每档各吃一次超时；并发请求、取到即用 |
| 评论接口 403 Access Deny | 请求头里带了 `x-router`（那是酷狗播放链 CDN 的专用头，评论不该带） |
| 匿名搜网易云返回 -462 | 数据中心 IP 被风控：换网络或在 App 内登录后再试 |
| 榜单详情匿名返回空 | 部分平台榜单详情要求登录态，匿名只能拿到壳 |
| 详情页结构正确却「出错啦」 | 字段是 `musicList` 才算数，`data` 只对搜索生效 |
| 装两个插件同名厂商互相打架 | `vendors[].id` 必须全局唯一，别直接用平台名 |
| 升级插件后用户仍是旧版 | 插件不热更：必须重新导入新版；App 侧只校验 sha256 |
