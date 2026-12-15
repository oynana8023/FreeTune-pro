# FreeTune 拓展包与插件开发指南（保姆级）

> 适用版本：App 0.0.72+ / 插件协议 v2
> 读者：想给 FreeTune 做音源插件的开发者，以及只想改一改别人脚本的高级用户
> 一句话：**App 是空壳，插件就是一个能联网的 `.js` 文件。你导出什么方法，App 就显示什么入口。**

---

## 目录

0. 先看懂三个词：插件 / 拓展包 / 订阅
1. 十分钟跑通第一个插件
2. 完整走一遍：从一个真实接口到能播的歌
3. 数据结构参考（MusicItem / MediaSource）
4. 全部可选方法（签名 + 返回示例）
5. vendors：让 App 知道「哪个平台能干什么」
6. 登录：四个方法 + 用户变量
7. 沙箱里能用什么、不能用什么
8. 报错与诊断：让用户知道该怪谁
9. 歌词最佳实践（酷狗播取酷狗词）
10. 性能：并发、缓存、预热
11. 自检三板斧：静态校验 / 插件体检 / 运行日志
12. 发布与分发（单文件 / manifest / 仓库 / zip）
13. 拓展包的边界与安全红线
14. 常见坑 30 条
15. 附录：命令速查、能力矩阵、错误码表

---

## 0. 先看懂三个词

| 名词 | 是什么 | 落在哪 |
|---|---|---|
| **插件（plugin）** | 一个 `module.exports = { ... }` 的 JS 文件，负责联网、解析、签名、取链 | `plugins/xxx.js`，装到 App 的 `plugins/` 目录 |
| **拓展包（extension pack）** | 分发形态。一个包 = 一个 `.js` + 一个 `manifest.json`（可选），用户导入后就是「装了个插件」 | GitHub / Gitee 仓库、CDN、zip |
| **订阅（subscription）** | 用户填清单（`.json`）或单文件（`.js`）地址，手动点「更新订阅」时重新拉取 | 地址存在 App 配置里；**不参与启动时自动更新**（自动更新只遍历已装插件） |

三条铁律，先记住：

1. **App 不内置任何厂商接口**，所有请求都发生在你的插件里，UA、Cookie、签名你自己管。
2. **能力靠声明**：没写 `getTopLists` 就没有榜单入口；`vendors` 里写 `play: 0`，App 就不会拿它当播放源。
3. **永远不要用 `platform` 字段判断来源**：App 会把每条曲目的 `platform` 改成插件标识。要用 id 前缀或 `rawId`（见 §3.3）。

---

## 1. 十分钟跑通第一个插件

### 1.1 准备

- 一个文本编辑器（VS Code 推荐）
- Node.js 18+（只为跑校验脚本，App 本身不需要）
- 任选：GitHub 账号 / Gitee 账号 / 自己的静态文件服务器

### 1.2 最小可用文件

新建 `my-source.js`：

```js
// 这两首是公开可商用的测试曲，先验证「装进去能出声」，再换成你自己的接口
const DEMO = [
    {
        id: "demo:1",
        title: "示例歌曲 A",
        artist: "示例歌手",
        album: "示例专辑",
        duration: 360,
        url: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    },
];

function toItem(t) {
    return { ...t, platform: "my-source" };
}

module.exports = {
    // platform 是唯一标识：安装、更新、卸载、去重都按它
    platform: "my-source",
    version: "1.0.0",
    name: "我的音源",
    author: "你的名字",
    supportedSearchType: ["music"],

    async search(query, page = 1) {
        const kw = String(query || "").trim();
        const hit = DEMO.filter(t => !kw || t.title.includes(kw));
        return { isEnd: true, data: page === 1 ? hit.map(toItem) : [] };
    },

    async getMediaSource(musicItem) {
        const hit = DEMO.find(t => t.id === musicItem.id);
        if (!hit) throw new Error("没有这首曲目");
        return {
            url: hit.url,
            // 多数直链服务按 UA 拦请求，浏览器 UA 最稳
            headers: {
                "User-Agent":
                    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
            },
            quality: "standard",
        };
    },
};
```

### 1.3 本地自检（30 秒）

校验器在**音源仓库**（本仓库 `sources` 分支的 `scripts/check-plugin.mjs`），先把那一份拉下来或直接在本仓库该分支目录里跑：

```bash
node scripts/check-plugin.mjs my-source.js
```

通过的样子：

```
校验通过：0 个 warning
```

有 error 就按提示改。校验器**不联网、不写盘**，可以反复跑。

### 1.4 装进 App

任选一种：

- **单文件**：把 `my-source.js` 传到 GitHub Gist / raw / 任意 CDN，拿到直链；App「设置 → 插件管理 → 从链接安装」粘贴。
- **本地文件**：把 `.js` 传到手机，用「从文件导入」。
- **仓库**：推到 GitHub 仓库，用户填仓库地址（见 §12.3）。

装好后回到 App：搜索框输入「示例」，能出两首；点播放能出声 —— 第一条链路就通了。

### 1.5 出问题怎么查

- App 内「设置 → 诊断/运行日志 → 插件体检」：看搜索 / 榜单 / 取链三条是不是绿的。
- 运行日志里搜你的 `platform`：`插件取链 … · standard · 歌名`、`插件失败：…`。
- 校验器只查结构，**查不到**接口风控、Cookie 失效、签名过期。

---

## 2. 完整走一遍：从一个真实接口到能播的歌

下面用「某站搜索接口」举例，走完 搜索 → 详情 → 取链 → 歌词。

### 2.1 搜索

```js
const axios = require("axios");

const API = "https://api.example.com";
const UA = "Mozilla/5.0 ... Chrome/120 Mobile Safari/537.36";

async function http(path, params) {
    const res = await axios.get(`${API}${path}`, {
        params,
        timeout: 8000,
        headers: { "User-Agent": UA, Referer: `${API}/` },
        validateStatus: () => true, // 别让 4xx/5xx 直接抛，自己判断更可控
    });
    if (res.status !== 200) {
        const err = new Error(`接口返回 ${res.status}`);
        err.code = res.status === 401 || res.status === 403 ? "AUTH_REQUIRED" : "NETWORK_ERROR";
        throw err;
    }
    return res.data;
}

function toItem(row) {
    return {
        // id 必须全局可区分：同平台内唯一即可，跨平台聚合时加厂商前缀（§3.3）
        id: `mysite:song:${row.id}`,
        title: row.name || "",
        artist: row.singer || "",
        album: row.album || "",
        artwork: row.cover || "",
        duration: Number(row.duration) || 0, // 单位必须是「秒」
        platform: "my-source",
        rawId: String(row.id), // 留一份原始 id，取链/取词时更好用
    };
}

module.exports = {
    // ...
    async search(query, page = 1, type = "music") {
        // type 只会是 supportedSearchType 里声明过的值
        if (type !== "music") return { isEnd: true, data: [] };
        const data = await http("/search", { kw: query, page, size: 20 });
        return {
            isEnd: data.list.length < 20,
            data: (data.list || []).map(toItem),
        };
    },
};
```

要点：

- `isEnd: true` = 没有下一页。判断错了会导致「一直加载」或「加载一次就到底」。
- 返回字段名必须是 `data`（搜索、评论、MV、按标签推荐都用 `data`）。
- `duration` 是**秒**。拿到毫秒要除以 1000，否则进度条会飞。

### 2.2 取链（最容易翻车的一步）

```js
async getMediaSource(musicItem, quality) {
    // quality: 'low' | 'standard' | 'high' | 'super'
    const rawId = musicItem.rawId || musicItem.id.replace(/^mysite:song:/, "");
    const info = await http("/song/url", { id: rawId, quality });

    if (!info.url) {
        // 分清「要登录」和「源站没有」
        const err = new Error(info.reason === "vip" ? "这首歌需要会员" : "拿不到音源");
        err.code = info.reason === "vip" ? "AUTH_REQUIRED" : "EMPTY_DATA";
        throw err;
    }

    return {
        url: info.url,
        headers: { "User-Agent": UA, Referer: `${API}/` }, // 很多 CDN 校验 Referer
        quality,
        size: info.size,          // 可选：给了 App 能显示下载体积
        maxAge: 120,              // 可选：这条 URL 多少秒内可复用（签名链一般 60~300）
        originSource: "mysite",   // 可选：这条链真正由谁出（换源兜底时填）
    };
}
```

规则：

- 返回 `{ url }` 对象最稳；直接返回字符串也能被兼容，但没法带 headers。
- 链接会过期：**不要自己在插件里长期缓存签名后的 URL**，用 `maxAge` 告诉 App 有效期。
- 音质降级别串行硬等：一次并发拿多档，先到先用（§10）。

### 2.3 歌词

```js
async getLyric(musicItem) {
    const rawId = musicItem.rawId || "";
    if (!rawId) return null;
    const data = await http("/lyric", { id: rawId }); // 自己实现，失败返回 null
    if (!data || !data.lrc) return null;               // 没有就是没有，别拿别人的词顶
    return { rawLrc: data.lrc };
}
```

**铁律**：用哪个平台出声，就只用那个平台取词。写跨平台兜底 = 用户会看到「唱这首、显示那首」的词，这是本项目最常被骂的 bug。

---

## 3. 数据结构参考

### 3.1 MusicItem（曲目）

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | ✅ | 全局唯一；跨平台聚合要带厂商前缀 |
| `title` | string | ✅ | 歌名，原样给（含 `&amp;` 之类 App 会做显示层解码） |
| `artist` | string | ✅ | 歌手，多位用 `、` 或 `/` 分隔，保持一个字符串 |
| `album` | string | ✅ | 专辑名，没有就 `""`（别写 null） |
| `artwork` | string | ✅ | 封面 URL，没有给 `""`，App 会用占位图 |
| `duration` | number | ✅ | **秒**（小数可以） |
| `platform` | string | ✅ | 插件标识；App 内部会改写，别用它判来源 |
| `rawId` | string | 建议 | 原始 id，取链/取词/取评论时最可靠 |
| `alias` | string | 可选 | 别名，同曲匹配歌词时会用到 |
| `source` | object | 可选 | 多音质内嵌音源 `{ low, standard, high, super }` |
| `url` | string | 可选 | 兜底直链（不想实现 `getMediaSource` 时可直接给） |
| `lyric` / `lrc` / `rawLrc` | — | 可选 | 内嵌歌词，一般不推荐（会过期） |

### 3.2 MediaSource（`getMediaSource` 的返回）

| 字段 | 说明 |
|---|---|
| `url` | 直链，必填 |
| `headers` | 请求头（UA / Referer / Cookie），直链被拦时先补这个 |
| `userAgent` | 单写 UA 的旧字段，等价于 headers 里那条 |
| `quality` | 这条链实际是什么档 |
| `size` | 字节数，可选 |
| `maxAge` | URL 有效期（秒），替代已废弃的插件级 `cacheControl` |
| `originSource` | 真正出链的厂商（`netease` / `kugou` / `qq`…） |
| `swapped` | 你是否为了拿到链换了源 |
| `originArtwork` | 换源后实际那首歌的封面 |
| `originId` | 换源后**实际出声那首**在该平台的 id（歌词/评论认它） |
| `originExact` | 这个 id 是否可信（相似歌猜出来的填 `false`，App 就不会拿它取词） |

### 3.3 平台前缀：聚合多平台时必须做

你的插件同时聚合酷狗 + 网易云时，曲目 id 必须能一眼看出归属：

```
kugou-lite:<hash>          → 酷狗
netease:<数字id>  / ne_song:<数字id> → 网易云
qq:<mid>                   → QQ
```

为什么：App 的 `platform` 字段会被改写成插件标识，只有 id 前缀 / `rawId` 能还原来源。走错这一步的后果是「换了源却还是原平台的声音」「歌词配错」。

---

## 4. 全部可选方法

> 「归口方法」= App 会调用；「扩展方法」= 只在音源实现了才显示入口。

| 方法 | 入口 | 参数 | 返回 | 备注 |
|---|---|---|---|---|
| `search(query, page, type)` | 搜索 | type ∈ 你声明的类型 | `{ isEnd, data: [] }` | 字段是 `data` |
| `getMediaSource(item, quality)` | 播放 | quality 四档 | `MediaSource \| null` | 必须能抛带 `code` 的错 |
| `getMusicInfo(item)` | 详情补全 | item | `Partial<MusicItem> \| null` | 列表字段缺、进详情要补时用 |
| `getLyric(item)` | 歌词 | item | `{ rawLrc } \| null` | 同平台取词 |
| `getAlbumInfo(album, page)` | 专辑页 | album + 页 | `{ isEnd, musicList }` | **字段是 `musicList`** |
| `getPlaylistInfo(playlist, page)` | 歌单页 | playlist + 页 | `{ isEnd, musicList, playlistItem? }` | 旧名 `getMusicSheetInfo` 已废弃 |
| `getArtistWorks(artist, page, type)` | 歌手页 | type ∈ music/album/sheet | `{ isEnd, data }` | 字段是 `data` |
| `getTopLists()` | 榜单入口 | — | `[{ title, data: [榜单] }]` | 分组可多组 |
| `getTopListDetail(list, page)` | 榜单详情 | 榜单 + 页 | `{ isEnd, musicList }` | **`musicList`**，写 `data` 会显示空 |
| `getMusicComments(item, page)` | 评论 | item + 页 | `{ isEnd, data: [Comment] }` | 匿名大多失败 |
| `getRecommendPlaylistTags()` | 推荐歌单分类 | — | `{ pinned?, data: [{title, data:[tag]}] }` | 旧名 `getRecommendSheetTags` |
| `getRecommendPlaylistsByTag(tag, page)` | 按标签推荐 | tag + 页 | `{ isEnd, data }` | 旧名 `getRecommendSheetsByTag` |
| `importMusicItem(urlLike)` | 粘贴单曲链接 | 链接 | `MusicItem \| null` | 分享链接导入 |
| `importPlaylist(urlLike)` | 粘贴歌单链接 | 链接 | `MusicItem[] \| null` | 旧名 `importMusicSheet` |
| `getMusicMVs(item, page)`（扩展） | MV 列表 | item + 页 | `{ isEnd, data }` | 必须配 `getVideoUrl` |
| `getVideoUrl(video, quality)`（扩展） | MV 播放 | video + 档 | `{ url }` | 签名常几秒过期，别缓存 |
| `getArtistImages(item, page)`（扩展） | 歌手写真 | item + 页 | `{ isEnd, data }` | 没有就不显示入口 |

字典型返回（可直接抄）：

```js
// 榜单分组
getTopLists: async () => ([
  { title: "热门榜", data: [
      { id: "hot", title: "热歌榜", coverImg: "", description: "每天更新", platform: "my-source" },
  ]},
]),

// 榜单/歌单/专辑详情（注意 musicList）
getTopListDetail: async (list, page = 1) => {
    const rows = await http("/rank", { id: list.id, page });
    return { isEnd: rows.length < 20, musicList: rows.map(toItem) };
},

// 评论
getMusicComments: async (item, page = 1) => {
    const rows = await http("/comment", { id: item.rawId, page });
    return {
        isEnd: rows.length < 20,
        data: rows.map(r => ({
            id: String(r.id),
            nickName: r.user,
            avatar: r.avatar,
            comment: r.content,
            like: r.like,
            createdAt: r.time * 1000,   // 毫秒时间戳（旧字段 createAt 仍兼容）
            replies: [],
        })),
    };
},
```

---

## 5. vendors：能力声明（协议 v2）

```js
vendors: [
  {
    id: "mysite",              // 全局唯一，别直接用 "kugou"/"qq" 这种公共名
    name: "我的站点",
    priority: 1,               // 越小越优先，App 选源时用
    abilities: {
      search: 1, play: 1, lyric: 1, comment: 1, mv: 1,
      rank: 1, sheet: 1, album: 1, artist: 1,
      login: "cookie",         // qr | cookie | oauth | none
    },
  },
],
```

规则：

- `1` 支持 / `0` 不支持；**不写视为未声明，兼容 v1 按「支持」处理**，但建议写全。
- 声明 `mv: 1` 就必须实现 `getMusicMVs` + `getVideoUrl`，否则校验器报 error。
- 声明 `play: 1` 才有资格当播放源；聚合包里像 QQ 这种「只用来搜/榜、不取链」的，必须写 `play: 0`。
- `lyric: 1` 代表「这个平台有词可配」。你如果对它返回 `null`（例如 QQ 从不作播放源），就该写 `0`，否则用户会以为能配 QQ 的词。
- `login` 是登录方式，不是「是否已登录」；状态由 `getAuthStatus()` 实时返回。

---

## 6. 登录：四个方法 + 用户变量

需要登录的源，实现这四个，App 才显示账号入口：

```js
async getAuthStatus() {
    // App 只信这个返回值；登录后把 token 存进你自己的状态
    return { loggedIn: Boolean(state.token), userName: state.nickname };
},

async loginQrCreate() {
    // 返回二维码：qrImage 可以是 URL，也可以是 data:image/png;base64,...
    return { key: state.qrKey, qrImage: state.qrImageUrl };
},

async loginQrPoll(key) {
    // status: waiting | scanned | success | failed
    if (state.loggedIn) return { status: "success" };
    return { status: "waiting" };
},

async logout() {
    state.token = "";
},
```

Cookie 型（扫不了码就贴 Cookie）：

```js
userVariables: [
    { key: "cookie", name: "登录 Cookie", hint: "从浏览器 F12 复制整行 Cookie" },
],

function cookieOf(env) {
    return env?.userVariables?.cookie || state.cookie || "";
}
```

要点：

- 用户变量是**字符串**，页面上填了什么就原样传进 `env.userVariables`。
- 登录态别写死进返回值以外的地方；App 不替你存 token，只显示状态。
- 没登录**不要拦截播放**：能匿名播就播，播不了再抛 `AUTH_REQUIRED`，让 App 弹「去登录」。
- 弹窗打扰有节制：登录提示一天最多一次是 App 侧策略，插件别自己弹。

---

## 7. 沙箱：能用什么、不能用什么

插件不是跑在浏览器里，是跑在 App 的 JS 引擎（Hermes）里，用 `Function` 编译执行。

### 7.1 可直接 `require` 的库（生态硬契约）

```js
const axios = require("axios");         // 已内置，超时默认 2s（自己可再调）
const cheerio = require("cheerio");     // 解析 HTML
const CryptoJS = require("crypto-js");  // MD5 / SHA / AES / Base64
const dayjs = require("dayjs");
const bigInt = require("big-integer");  // 大数（签名常用）
const qs = require("qs");
const he = require("he");               // HTML 实体解码
const webdav = require("webdav");
const cookies = require("@react-native-cookies/cookies"); // no-op 兼容
```

注意：

- 每个插件拿到的是**独立 axios 实例**，你改 `defaults` / 拦截器不会串到别的插件，也不会影响 App 自身网络层。
- 插件默认超时 2 秒（`axios.create({ timeout: 2000 })`），慢接口请在请求里显式传更长 `timeout`。
- `CryptoJS.MD5` 在**模块顶层**求值阶段可能不可用（校验器沙箱限制），签名函数放进方法里再调。

### 7.2 没有的东西

| 没有 | 替代 |
|---|---|
| `window` / `document` / `localStorage` | 用内存变量 + `env.userVariables` |
| `fetch` | 用 `axios` |
| `eval` / `new Function` | 别用，会被拦 |
| 文件系统 | 不支持读写本地文件 |
| 定时器长跑 | `setTimeout` 可用但别指望 App 后台保活 |

### 7.3 `env` 里能读到什么

```js
// 平台注入的全局 env（部分源通过函数参数拿，注意不同实现路径）
env.appVersion   // "0.0.72"
env.os           // "android" | "ios"
env.lang         // "zh-CN"
env.userVariables.cookie  // 用户变量
```

---

## 8. 报错与诊断：让用户知道该怪谁

抛错时带 `code`，App 诊断中心会按它分桶，用户一眼看出「是网断了、源站挂了、还是要开会员」。

| code | 归属 | 典型场景 | 用户看到的解释 |
|---|---|---|---|
| `PLUGIN_ERROR` | 插件 | 解析失败、字段缺失、代码异常 | 插件解析出错（更新插件试试） |
| `EMPTY_DATA` | 源站 | 接口通了但没数据、歌下架 | 源站没有可用数据 |
| `AUTH_REQUIRED` | 源站 | 需要登录 / VIP / 地区限制 | 需要登录或会员 |
| `RATE_LIMITED` | 源站 | 风控、验证码、429 | 被源站限流，稍后再试 |
| `NETWORK_ERROR` | 网络 | 超时、连接重置、DNS | 网络不稳定 |
| `NOT_FOUND` | 源站 | 404、资源不存在 | 资源不存在 |

```js
const err = new Error("需要登录后才能播放");
err.code = "AUTH_REQUIRED";
throw err;
```

原则：

- **不要把所有错都吞成 `null`**。吞掉 = 用户看到「什么都没有呀」，不知道是自己没网还是插件坏了。
- 也别谎报：接口 200 但字段空，是 `EMPTY_DATA`，不是 `PLUGIN_ERROR`。
- 报错文案写人话，不要甩 JSON。

---

## 9. 歌词最佳实践

目标：**用哪个平台出声，就只用那个平台取词；取不到就显示「暂无歌词」，绝不拿别的歌的词顶。**

```js
async getLyric(musicItem) {
    // 1. 先判「实际出声的是哪个平台」
    const vendor = vendorOf(musicItem); // 自己实现：看 id 前缀 / rawId

    // 2. 只走本平台
    if (vendor === "netease") return await neteaseLyric(musicItem);
    if (vendor === "kugou") return await kugouLyric(musicItem);
    return null; // QQ 之类从不出声的平台：直接没词，别猜
},

async function neteaseLyric(item) {
    const id = idFrom(item);           // netease:123 → "123"
    if (id) {
        const hit = await fetchById(id); // 同 id 直取最准
        if (hit) return { rawLrc: hit };
    }
    // 没有 id 才搜索兜底，且必须严格核对「同名 + 同歌手 + 时长差 ≤ 8 秒」
    return null;
},
```

三条判定（搜索兜底时必须全中）：

1. 歌名整串相等（去空格/括号内容后比较）；
2. 歌手匹配（都有歌手、且全等或一方包含另一方）；
3. 时长差 ≤ 8 秒（双方时长都知道时）。

宁可没词，也不要错配。错配的歌词是「看起来能用、实际全是错的」，比空白更难发现。

---

## 10. 性能：并发、缓存、预热

| 做法 | 说明 |
|---|---|
| 音质并发 | `low/standard/high` 一次并发拿，先到先用；串行会「每档吃一次超时」 |
| 榜单/详情并发 | 多平台聚合时 `Promise.allSettled`，单平台失败不要拖垮整页 |
| 别自建长缓存 | 签名 URL 用 `maxAge` 交给 App 的媒体缓存；自己缓存容易拿到过期链 |
| 预热 | App 会预热次曲；插件侧把常用曲目的解析结果短时记忆（60s 级）即可 |
| 超时 | 慢接口显式 `timeout: 8000`；默认 2 秒会误杀 |
| 重试 | 只对 429/5xx 做 1 次退避重试，4xx 直接抛业务错误 |

指标参考：一次 `search` < 800ms、`getMediaSource` < 1.5s、`getLyric` < 1s 算合格；超过 3 秒用户就会觉得「点了没反应」。

---

## 11. 自检三板斧

### 11.1 静态校验（提交前必跑）

```bash
node scripts/check-plugin.mjs path/to/plugin.js
node scripts/check-plugin.mjs path/to/manifest.json
```

它检查：

- 有没有 `module.exports`；`platform` 是否合法（不能是保留值 `local`）
- 方法是否成对（`getMusicMVs` ↔ `getVideoUrl`）
- `vendors` 结构、`abilities.login` 合法值
- 登录四方法是否完整
- manifest 的 `sha256` 是否 64 位十六进制、`packages` 是否存在
- LX 事件式源（`lx.on("request")`）会被识别，并提示它只能给酷狗曲目取链
- 顶层执行错误、超时（沙箱 3 秒）

退出码 0 = 无 error。**warning 可以带着发，error 不行。**

### 11.2 插件体检（装上之后）

App「设置 → 关于/诊断 → 运行日志 → 插件体检」，跑三步：

1. 搜索（关键词「周杰伦」）——返回空会明确写「关键词或风控，不代表插件坏了」
2. 榜单列表
3. 逐厂商取链

全绿说明三条主链通；哪条红就照提示查（参数顺序、登录态、地区限制）。

### 11.3 运行日志

日志里和插件相关的行：

```
插件取链 成 874ms · standard · 歌名
链路 soloPackage 成 875ms · 歌名
换源出声：歌名 · 由 netease 提供 · 620ms
歌词：命中 · netease · id=… · 歌名
歌词：无 · netease 上这首没有可解析的词 · 歌名
插件失败：mysite×2
```

看到 `插件失败` 就去看诊断条目的 `code`，按 §8 分桶。

---

## 12. 发布与分发

### 12.1 单文件（最省事）

把 `.js` 放 raw / CDN，用户粘链接。改动后必须**改 `version`**，否则 App 认为没变。

### 12.2 manifest（推荐，支持订阅与完整性校验）

```json
{
  "schema": 2,
  "name": "我的音源订阅",
  "version": "1.0.0",
  "packages": [
    {
      "platform": "my-source",
      "id": "my-source",
      "name": "我的音源",
      "version": "1.0.0",
      "file": "my-source.js",
      "desc": "一句话说明",
      "abilities": ["搜索", "播放", "歌词"],
      "sha256": "把 my-source.js 算出的 64 位小写十六进制贴这里",
      "size": 12345,
      "vendors": [
        {
          "id": "mysite",
          "name": "我的站点",
          "priority": 1,
          "abilities": { "search": 1, "play": 1, "lyric": 1, "login": "none" }
        }
      ]
    }
  ]
}
```

算 sha256：

```bash
# macOS / Linux
shasum -a 256 my-source.js
# 或
sha256sum my-source.js
# Windows PowerShell
Get-FileHash .\my-source.js -Algorithm SHA256
```

**每次改完 `.js` 必须同步三处**：`version`、`sha256`、`size`。不匹配 = 用户装不上（App 会保留旧版并提示校验失败）。

### 12.3 仓库地址

用户填 `https://github.com/you/repo` 或 `https://gitee.com/you/repo`，App 读仓库里的 `plugins/manifest.json`（Gitee 会依次试 `master` / `main`）。

推荐目录：

```
your-repo/
├── plugins/
│   ├── manifest.json
│   └── my-source.js
├── README.md          # 用法、能力、免责声明
└── LICENSE
```

### 12.4 zip

把若干 `.js` 打包成 zip，用户导入后逐个安装；单文件上限 4MB。

### 12.5 持续更新：让用户不用再手动导入

这是最常问的一件事，直接给答案：**把插件装在仓库里 + 打开「软件启动时自动更新插件」，以后你只改仓库，用户重启 App 就自动更新。**

原理（0.0.72 的实际行为）：

1. 用户从仓库导入时，App 记下这条 `.js` 的 raw 地址（`installUrl`/`lastFetchedUrl`）。
2. 开启 `设置 → 基本设置 → 软件启动时自动更新插件` 后，App **启动时**（且距上次检查 ≥ 24 小时）对每个插件按记录的地址重新拉源码。
3. 拉到的新源码 `version` 比已装版本**严格更新**才会提交；同版本不覆盖，旧版本会被拒（防降级）。
4. 所以只要：**raw 地址不变 + 每次改代码都改 `version`**，用户就不需要再导入一次。

约束（很重要）：

- **文件路径不能变**：`plugins/my-source.js` 一旦装过，就别改名/挪目录，否则记录的地址 404，更新静默失败。
- **必须是 raw 直链可匿名访问**：Gitee 私有仓库的 raw 需要 token，会自动更新失败 → 建议公开发布，或把 token 拼进 URL（不推荐，会泄露）。
- **自动更新是「冷启动 + 24 小时节流」**：不是热更，用户杀掉 App 再开才会检查；当天已检查过就跳过。
- **更新只看 `version`**：内容改了但版本号没改，App 认为「已是最新」。
- 插件更新不需要重装 App；App 自身的版本（minAppVersion）不够时，会拒装并提示。
- 「从网络安装插件」与「订阅设置」的分工：前者贴**仓库地址或直接 `.js`/`.json` 地址**，装一次并记下 raw 地址供自动更新；后者只是长期保存一份清单，要用户手动点「更新订阅 / 更新全部插件」才会检查。想「用户什么都不用做」就靠前者 + 自动更新开关。

日常维护节奏就是三步：

```bash
# 1. 改 js，并把 version 从 1.0.3 改成 1.0.4
# 2. 刷新清单里的 version / sha256 / size
shasum -a 256 plugins/my-source.js
# 3. 推上去，用户下次冷启动自动更新
git add -A && git commit -m "v1.0.4: 修复取链" && git push
```

### 12.6 版本与升级纪律

- 改逻辑就改 `version`，哪怕只改一行。
- 不要降级：App 默认拒装比已装版本旧的包（开关可关，但别指望用户去关）。
- 交付节奏：**插件类修复只发 `.js`**，不需要用户重装 App。

---

## 13. 拓展包的边界与安全红线

**能做**：联网取数据、解析、签名、按需登录、声明能力、分发。

**不能做**：

| 红线 | 原因 |
|---|---|
| 把源码/密钥打包进 App（App 是空壳） | 空壳不带源码、不带预置下载地址、不带自动更新 |
| 内嵌自动更新、偷偷热更 | 插件不热更，必须用户重新导入 |
| 收集用户信息、上传行为数据 | 只做播放所需的最小请求 |
| 破解付费内容、绕过版权保护 | 违法，且会导致源站风控、用户被封 |
| 把 token / Cookie 打到第三方域名 | 凭据只发给源站 |
| 在插件里弹自建 UI | App 不提供插件 UI 容器，别尝试 |

合规建议：README 写清「仅供个人学习/自有账号使用」，声明不提供任何破解能力。

---

## 14. 常见坑 30 条

| # | 现象 | 原因 / 改法 |
|---|---|---|
| 1 | 装完搜不到东西 | 没实现 `search`，或字段不是 `data` |
| 2 | 榜单点进去「什么都没有呀」 | 详情返回了 `data`，必须是 `musicList` |
| 3 | 专辑/歌单页空 | 同上，`musicList` |
| 4 | 播放全失败 | 取链返回空 / 链接过期 / 需要登录 |
| 5 | 换了源还是原平台的声音 | id 没厂商前缀，App 判不出归属 |
| 6 | 装完还是旧版 / 没触发更新 | `version` 没改（App 只按版本号判新旧） |
| 7 | MV 列表点不动 | 只写 `getMusicMVs`，没写 `getVideoUrl` |
| 8 | 取链成功但一直转圈 | 直链被 UA 拦：`getMediaSource` 要回 `headers` |
| 9 | 切歌很慢 | 多档音质串行试错，改并发 |
| 10 | 评论 403 Access Deny | 带了 `x-router`（那是播放链 CDN 专用头） |
| 11 | 网易云匿名搜索 -462 | 数据中心 IP 被风控，换网络或登录 |
| 12 | 榜单详情匿名空 | 部分平台要登录态，匿名只有壳 |
| 13 | 两个插件同厂商打架 | `vendors[].id` 必须全局唯一 |
| 14 | 升级后还是旧版 | 插件不热更，重新导入新版 |
| 15 | 歌词配错（唱 A 显示 B 的词） | 跨平台兜底了，改成「同平台取词」 |
| 16 | 歌词「大部分没有」 | 判候选时字段名写错（酷狗是 `song` 不是 `songname`） |
| 17 | 时长显示 1000 倍 | `duration` 填了毫秒，要除以 1000 |
| 18 | 封面全是占位图 | `artwork` 空或用了 http（部分机型拦明文） |
| 19 | 搜索一直转圈 | `isEnd` 永远 false |
| 20 | 加载一次就到底 | `isEnd` 判断错（空数组也 true 了） |
| 21 | 插件体检「搜索返回空」 | 参数顺序错：`search(query, page, type)`，页码位别塞类型 |
| 22 | 顶层代码报错装不上 | 顶层别做网络请求/读 env，放进方法里 |
| 23 | `CryptoJS.MD5` 顶层 undefined | 校验沙箱限制，签名放方法内 |
| 24 | 超时 2 秒就失败 | 默认 axios 超时 2s，慢接口显式加大 |
| 25 | 换源后封面 404 | 返回 `originArtwork` |
| 26 | 评论/歌词跟着原平台走 | 要用 `originId`（实际出声那首的 id） |
| 27 | 详情页「出错啦」 | 接口 4xx 没分类，全成了 `PLUGIN_ERROR` |
| 28 | 用户变量读不到 | 写成 `env.userVariables.cookie` 前先判 `env` 是否存在 |
| 29 | 二维码不显示 | `loginQrCreate` 返回的 `qrImage` 不是 URL/base64 |
| 30 | 装两个源后播放串台 | 播放源 `play: 0` 的厂商被当成备用取链了 |

---

## 15. 附录

### 15.1 命令速查

```bash
# 静态校验（插件 / manifest）
node scripts/check-plugin.mjs plugins/my-source.js
node scripts/check-plugin.mjs plugins/manifest.json

# 版本漂移检查（App 仓库：改 src/ plugins/ android/ scripts/ 必须升版）
npm run check:version

# 插件 sha256（macOS/Linux）
shasum -a 256 my-source.js
```

### 15.2 能力矩阵（App 支持度）

| 能力 | 需要的方法 | App 入口 |
|---|---|---|
| 搜索 | `search` | 搜索页 |
| 播放 | `getMediaSource` | 播放条 / 播放页 |
| 歌词 | `getLyric` | 歌词页 |
| 评论 | `getMusicComments` | 评论页 |
| 榜单 | `getTopLists` + `getTopListDetail` | 发现页榜单 |
| 歌单 | `getPlaylistInfo`（+ `getRecommendPlaylistTags` / `getRecommendPlaylistsByTag`） | 歌单页 / 推荐 |
| 专辑 | `getAlbumInfo` | 专辑页 |
| 歌手 | `getArtistWorks` | 歌手页 |
| MV | `getMusicMVs` + `getVideoUrl` | MV 页 |
| 歌手写真 | `getArtistImages` | 歌手页 |
| 链接导入 | `importMusicItem` / `importPlaylist` | 粘贴链接 |
| 登录 | `getAuthStatus` + `loginQrCreate` + `loginQrPoll` + `logout` | 账号页 |

### 15.3 错误码表

见 §8，直接抄：

```js
PLUGIN_ERROR | EMPTY_DATA | AUTH_REQUIRED | RATE_LIMITED | NETWORK_ERROR | NOT_FOUND
```

### 15.4 最小模板仓库（作者自己的仓库，与本 App 无关）

```
my-source-pack/
├── plugins/
│   ├── manifest.json
│   └── my-source.js
├── README.md
└── LICENSE
```

README 至少写：能做什么 / 需要什么账号 / 怎么装 / 免责声明。

### 15.5 提交前 checklist

- [ ] `node scripts/check-plugin.mjs` 0 error
- [ ] `version` 改过了
- [ ] manifest 的 `sha256` / `size` 同步了
- [ ] 装上后「插件体检」搜索 / 榜单 / 取链全绿
- [ ] 搜索能出结果、点播能出声、歌词同平台
- [ ] 断网 / 未登录 / 会员曲三种情况都有可读报错
- [ ] README 有能力说明与免责声明

---

有任何一条对不上，先看 §14 常见坑，再看 §11 的三板斧。还搞不定就把运行日志导出，日志里 `插件取链 / 插件失败 / 歌词：无` 这几行足够定位。
