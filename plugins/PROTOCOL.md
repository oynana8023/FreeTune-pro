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

## 7. 安全与约束

- 插件在受限 JS 环境运行，只能通过 `env` 拿用户变量、通过 `request` 类能力访问网络
- 卸载会删除源码、Cookie、插件变量，不留痕迹
- 插件不得内置任何凭据；需要登录的凭据由 App 登录流程写入 `userVariables`
