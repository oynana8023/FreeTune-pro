# FreeTune 插件 / 扩展包协议（App 内置标准 v1）

App 只做“壳 + 协议”：不认识任何具体厂商接口。插件声明了哪些能力，App 才显示对应板块；
没声明的一律隐藏，不报错、不占位。

## 1. 包结构

```
单文件插件        plugins/xxx.js         （一个 module.exports 对象）
扩展包清单        plugins/manifest.json  （在线仓库 / 自建源用）
压缩包            xxx.zip               （内含一个或多个 .js 与可选 manifest.json）
```

### manifest.json

```json
{
  "packages": [
    {
      "platform": "kugou-lite",
      "name": "夏风Pro",
      "version": "2.3.0",
      "file": "kugou-lite.js",
      "desc": "一句话介绍",
      "abilities": ["播放", "评论", "MV"],
      "accountRoute": "kugou-account"
    }
  ]
}
```

App 每次启动读远程 manifest，与已装版本比对，不一致就静默更新该包。
`platform` 必须与插件源码里的 `platform` 一致。

## 2. 插件对象

```js
module.exports = {
  platform: "xxx",          // 唯一标识，安装/卸载/更新都按它
  version: "1.0.0",
  author: "…",
  description: "…",
  defaultSearchType: "music",
  supportedSearchType: ["music","album","artist","sheet","mv"],
  // 可选：声明「id 前缀 → 厂商」，不写也能用（内置表覆盖 qq/ne/netease/kugou 的历史写法）
  idPrefixes: { kuwo: "kuwo", xf_qq_song: "qq" },
  userVariables: [{ key, name, hint }],   // 需要用户填的变量（Cookie 等）
  // ……方法见下
};
```

## 3. 能力方法（声明即启用，不声明即隐藏）

| 方法 | 能力 | App 侧表现 |
|---|---|---|
| `search(query,page,type)` | 搜索 | 搜索页对应 tab；缺 type 即不支持该类型 |
| `getMediaSource(item,quality)` | 播放 | 能作为播放源；否则该源只能浏览 |
| `getMusicInfo(item)` | 详情补全 | 分享/详情页元信息 |
| `getLyric(item)` | 歌词 | 歌词页/歌词按钮 |
| `getMusicComments(item,page)` | 评论 | 播放器与列表的“评论”入口 |
| `getMusicMVs(item,page)` + `getVideoUrl(mv,quality)` | MV | MV 入口、MV 页（两者需同时声明） |
| `getTopLists()` + `getTopListDetail(item,page)` | 排行榜 | 榜单页/首页榜单板块 |
| `getRecommendPlaylistTags()` + `getRecommendPlaylistsByTag(tag,page)` | 推荐歌单 | 推荐歌单页/首页宝藏歌单 |
| `getPlaylistInfo(item,page)` | 歌单详情 | 歌单详情页 |
| `getAlbumInfo(item,page)` | 专辑详情 | 专辑详情页 |
| `getArtistImages(artist)` | 歌手写真 | 分享图、歌手页 |
| `importMusicSheet(url)` | 导入歌单 | 导入面板 |
| `importMusicItem(url)` | 导入单曲 | 粘贴分享链时的单曲识别 |
| `searchLyric(keyword,page)` | 歌词搜索 | 歌词页「搜歌词」入口 |
| `getLyricById(candidate)` | 按候选取词 | 歌词搜索选中后取词 |
| `exportPlaylist(list,format)` | 导出歌单 | 播放列表「导出」入口 |

旧名兼容：`getMusicSheetInfo→getPlaylistInfo`、`getRecommendSheetTags→getRecommendPlaylistTags`、`getRecommendSheetsByTag→getRecommendPlaylistsByTag`。

## 4. 返回结构（必须严格匹配，否则页面会空/报错）

- 列表类（search / comments / MV / 推荐歌单）：
  `{ isEnd: boolean, data: Item[] }`
- 详情类（榜单 / 歌单 / 专辑）：
  `{ isEnd: boolean, musicList: Item[], playlistItem?: { title, artwork, worksNum }, albumItem?: { title, artwork } }`
  **不要只返回 `data`**，详情页只读 `musicList`。
- 播放：
  `{ url, headers?, quality }`；失败返回 `null` 或抛错（App 会走兜底链）。
- 歌单分组（getTopLists）：
  `[{ title, data: SheetItem[] }]`；多个分组 → 页面自动生成切换标签。
  同一分组内条目带 `platform` 字段时，也会按平台拆成标签。

## 5. 条目字段

```js
// 歌曲
{ id, platform, source?, rawId, title, artist, album?, artwork?, duration? }
// 榜单/歌单/专辑卡
{ id, platform, source?, rawId, title, artist?, artwork?, worksNum?, description? }
// 评论
{ id, nickName, avatar?, comment, like?, createdAt? }
// MV
{ id, source?, rawId, mvid?, title, artist?, artwork?, duration? }
```

`platform` 用来反查插件与切源；跨源播放时 App 只接受“歌名 + 歌手严格一致”的换源。

## 6. 安装 / 导入

1. **单文件**：选 .js 直接装（`installPluginFromLocalFile`）
2. **网络直链**：粘贴 .js 的 raw 地址
3. **GitHub 仓库**：粘贴仓库地址，App 读 `plugins/manifest.json` 后按序安装
4. **压缩包**：解压后识别 `*.js` 逐个安装，附 manifest.json 时按版本覆盖

导入后 App 立即按 `supportedMethods` 重建能力矩阵：只有播放能力的源，只出现搜索/播放/歌词/封面，
评论、MV、榜单、歌单、专辑、写真入口全部不显示。

## 6.5 导入 / 导出 / 歌词搜索（协议 v2 增量）

### 导入

`importMusicSheet(url)` / `importPlaylist(url)` / `importMusicItem(url)` 都接受「整段分享文本」，
插件自己从里面取第一个 http 链接。返回：

- 歌单：`MusicItem[]`（**完整列表**，不要只给第一页）
- 单曲：`MusicItem | null`

各平台当前支持的链接形态（2026-12 实测）：

| 平台 | 歌单 | 单曲 |
|---|---|---|
| QQ音乐 | `y.qq.com/n2/m/share/details/taoge.html?id=`、`/playlist/<disstid>`、`?disstid=` | `songDetail/<songmid>`、`?songmid=&songid=` |
| 酷狗 | `www.kugou.com/yy/special/single/<id>.html`、`m.kugou.com/share/zlist.html?listid=`、`t1.kugou.com/…`（短链跟随跳转） | `www.kugou.com/mixsong/<hash>.html` |
| 网易云 | `music.163.com/playlist?id=`、`163cn.tv` / `163cn.link` 短链 | `music.163.com/song?id=`、短链 |

约定：

- `importMusicSheet(url)` 收到单曲链接时也接受，返回只含一条的数组（用户常把单曲粘进「导入歌单」）；
- 解析不到 id 时返回 `null`，**不得**用猜出来的 id 去请求（会导进别人的歌单）；
- 导入结果按「歌名归一 + 歌手 + 时长 ±8s」去重，同一链接导两次队列不应变长；
- 需要登录才能读的歌单，抛 `AUTH_REQUIRED`，不要静默返回空。

### 导出

```js
exportPlaylist(list, format) // format: 'txt' | 'm3u' | 'json'
// → { name, format, content, mime? }
```

- 插件**拿不到稳定直链**（直链有时效、且依赖登录态），因此 `m3u` 只写
  `#EXTINF` 元信息 + 一行 `# 无直链：<source> / <id>` 注释，不伪造 URL；
- `txt` 为「歌名 - 歌手」逐行清单；`json` 为结构化清单，供其他工具二次处理；
- App 落盘位置与命名由 App 决定，插件只负责内容。

### 歌词搜索

```js
searchLyric(keyword, page) // → { isEnd, data: [{ id, rawId, title, artist, duration, accesskey? }] }
getLyricById(candidate)    // → { rawLrc, translation? } | null
```

- **兼容老 App**：歌词搜索面板实际调用的是 `search(keyword, page, "lyric")`（FreeTune 旧协议），
  并且要求 `supportedSearchType` 里含 `lyric`，否则面板会显示「没有支持搜索歌词的插件」。
  所以三个方法都要：`search` 的 `lyric` 分支 + `searchLyric`（新协议）+ `getLyric` 能吃候选对象；
- 两个方法必须成对出现（只有搜索没有取词 = 用户选中后拿不到词）；
- 候选里的 `rawId` 是插件自己的取词句柄（酷狗是 lyric id + accesskey，QQ 是 songmid，网易云是歌曲 id）；
- 取不到词返回 `null`，不要抛错，也不要用别的歌的词顶上。

### 试听片段（trial）

VIP/付费曲在各家都可能「取链成功但只给约 30 秒」。约定：

- `getMediaSource` 成功返回里若带 `trial: true`（可带 `trialSeconds`），表示**这不是完整源**；
- 插件不得把试听片段伪装成完整源：夏风Pro 内部回落到网易云时，会按「声明时长 × 64kbps」估算体积下限，明显偏小即判 `trial` 并放弃，交给上层换源；
- 上层拿到 `trial` 可以照常播放（至少能出声），但不能再记成「已换到完整源」。

## 7. 安全与约束

- 插件在受限 JS 环境运行，只能通过 `env` 拿用户变量、通过 `request` 类能力访问网络
- 卸载会删除源码、Cookie、插件变量，不留痕迹
- 插件不得内置任何凭据；需要登录的凭据由 App 登录流程写入 `userVariables`

---

# 协议 v2（App 0.0.3+，向后兼容 v1）

v1 的包不需要改，照样能装、能用。v2 只是在同一个 `module.exports` 上**加字段**，
让 App 知道"这个包里到底有哪些平台、每个平台能干什么"。

## 5. schema 与 vendors（能力矩阵）

`manifest.json` 增加 `schema: 2`，每个包增加 `vendors` 数组；插件源码里也写一份同样的
`vendors`（安装后 App 读源码，不依赖清单）。

```json
{
  "schema": 2,
  "packages": [{
    "platform": "kugou-lite",
    "version": "3.1.0",
    "file": "kugou-lite.js",
    "sha256": "…64 位十六进制…",
    "vendors": [
      { "id": "kugou",   "name": "酷狗概念版", "priority": 1,
        "abilities": { "search":1,"play":1,"lyric":1,"comment":1,"mv":1,"rank":1,"sheet":1,"album":1,"artist":1,"login":"qr" } },
      { "id": "netease","name": "网易云",     "priority": 2,
        "abilities": { "search":1,"play":1,"lyric":1,"comment":1,"mv":1,"rank":1,"sheet":1,"album":1,"artist":1,"login":"cookie" } },
      { "id": "qq",     "name": "QQ音乐",     "priority": 3,
        "abilities": { "search":1,"play":0,"lyric":1,"comment":0,"mv":0,"rank":1,"sheet":1,"album":1,"artist":0 } }
    ]
  }]
}
```

字段约定：

| 字段 | 含义 |
| --- | --- |
| `id` | 厂商标识，必须和插件内 `routeOf/vendorOf` 返回值一致（`kugou` / `netease` / `qq` …） |
| `priority` | 越小越优先；仅用于"同一个请求多个厂商都能给"时的默认顺序 |
| `abilities.*` | `1` 支持 / `0` 不支持；缺省视为"未声明，按支持处理"（兼容旧包） |
| `abilities.login` | `qr` / `cookie` / `oauth` / `none`；没有就不显示"登录"入口 |
| `sha256` | 可省略；给了 App 会先校验再安装，不匹配直接判失败并保留旧版本 |

App 行为：能力为 `0` 的入口**不渲染**（评论按钮、MV 入口、登录页等），
而不是渲染后点了报错。未声明能力的包保持 v1 行为。

## 6. 鉴权（可选能力）

包内平台需要登录时，按下面四个方法暴露；App 只调这四个，不认厂商细节：

```js
async getAuthStatus()            // → { loggedIn: boolean, nickname?: string, avatar?: string }
async loginQrCreate()            // → { key: string, qrUrl?: string, qrImage?: string }
async loginQrPoll(key)           // → { status, message?, credential? }
                                 //   status: "waiting"|"scanned"|"success"|"failed"|"expired"
                                 //   success 时必须给 credential（字符串，插件自定义格式）
async logout()                   // → void
```

约定：

- `credential` 是登录成功后的凭据，App 原样落盘，重启后通过 `setup` 的 userVariables 回推插件，插件自己解析、自己用；
- QR 二维码的绘制由 App 完成（`qrUrl` 或 `qrImage` 二选一），插件只管拿 key 和轮询状态；
- App 侧有一层能力桥：四个方法齐全 → 走插件；不齐全 → 回落 App 内置的过渡实现（当前只有酷狗）。所以第三方包补齐四方法后，账号页会自动切到插件，App 不用发版；
- 没有四方法的包，App 不显示账号入口（不会再出现"点了没反应"）。

## 7. 错误码与可诊断性

插件抛错请尽量带 `code` 字段，App 诊断中心按它分层，用户/开发者能一眼区分责任方：

| code | 归属 | 含义 |
| --- | --- | --- |
| `PLUGIN_ERROR` | 插件 | 插件内部异常（解析失败、字段缺失） |
| `EMPTY_DATA` | 源站 | 接口通了但没数据（空列表、空 vkey） |
| `AUTH_REQUIRED` | 源站 | 需要登录 / 需要 VIP |
| `RATE_LIMITED` | 源站 | 触发风控（如 `-462`、验证码） |
| `NETWORK_ERROR` | 网络 | 超时、DNS、连接重置 |

## 8. 回退与完整性

- 安装新版本前，App 会把旧版源码留成 `prev-<platform>.js`；
- 同一插件 10 分钟内累计 3 次"插件自身"失败，自动回退上一版并提示（一版只回退一次）；
- 清单带 `sha256` 时，下载后先校验再安装；不带则跳过（不阻断）。

> 维护提醒：每次改 `plugins/kugou-lite.js` 都要同步刷新 `manifest.json` 的 `sha256`
> 与 `version`，否则在线更新的包会因校验失败被拒装（本地已装版本不受影响）。

## 9. 外部源兼容策略（v2 起）

| 来源格式 | 处理 |
| --- | --- |
| FreeTune / MusicFree 单对象插件（`module.exports = { platform, version, ...方法 }`） | 直接导入，按方法存在性自动得出能力摘要，导入成功提示"能力：搜索/榜单/播放…" |
| 订阅清单 `{ "plugins": [{ "url": ... }] }` | 逐个导入，失败的单独列原因 |
| GitHub / Gitee 仓库地址 | 自动读 `plugins/manifest.json`（Gitee 依次试 `master`/`main`），再按清单逐个装 |
| zip 包（内含多个 .js） | 解出全部 `.js` 逐个安装，单个失败不影响其它，单文件上限 4MB |
| LX / 落雪事件式源（`globalThis.lx` + `request` 事件，无 `module.exports`） | 由 App 内置桥接包成插件（platform 为 `lx-<源码 hash>`），能力只含取链/歌词；**仅酷狗曲目**可用（依赖 32 位 hash 映射），网易云/QQ 曲目会明确报"缺少 hash 映射" |
| 只有播放取链、没有搜索/榜单的"纯取链"源 | 允许安装；能力摘要显示"（缺 搜索）"，只在播放兜底链里参与 |

判定一律基于源码文本特征，不看域名后缀：`.js` 也可能是网页，反过来短链也可能直接给源码。

## 10. 多源运行规则

聚合源/单源的行为细则（聚合顺序、播放优先级、分类归一、导入自检、熔断）见 `docs/AGGREGATION.md`，与本协议配套执行。
