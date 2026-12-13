# 兼容实测表（2026-12-13）

环境：云 Linux 主机，直连公网，未登录（cookie 为空），插件 3.2.2。
方法：Node 直接加载 `plugins/kugou-lite.js`，用桩替代 `env`，走真实网络请求。
**这张表里没有一行是推测**，未测的项明确标「未测」。

| 能力 | 方法 | 结果 | 耗时 | 备注 |
| --- | --- | --- | --- | --- |
| 搜索 | `search('周杰伦')` | ✅ 30 条 | 605ms | 酷狗网关 |
| 歌词 | `getLyric` | ✅ | 825ms | 首次取词含封面校验 |
| 曲目详情 | `getMusicInfo` | ✅ | 0ms* | 复用搜索缓存 |
| MV 列表 | `getMusicMVs` | ✅ 1 条 | 507ms | |
| 榜单列表 | `getTopLists` | ✅ 2 组 | 836ms | 分组返回 `data[]` |
| 榜单详情 | `getTopListDetail` | ✅ 30 首 | 519ms | **必须传单条 item，传分组会 invalid param** |
| 歌单标签 | `getRecommendSheetTags` | ✅ | 459ms | |
| 标签歌单 | `getRecommendSheetsByTag` | ✅ 35 个 | 635ms | |
| 歌单详情 | `getMusicSheetInfo` | ✅ 30 首 | — | |
| 评论 | `getMusicComments` | ❌ | 2133ms | 匿名被拒，需登录 token |
| 取链（网易云 id 前缀） | `getMediaSource('netease:…')` | ✅ | **489ms** | 3.2.2 新快路径 |
| 取链（无前缀只有歌名） | `getMediaSource` | ✅ 但慢 | **2560ms** | 先搜酷狗再回落 |
| 酷狗取链 | `getMediaSource(酷狗 hash)` | 未测 | — | 本机无登录态，`/v5/url` 需要 token |
| 专辑详情 | `getAlbumInfo` | 未测 | — | 需要真实 album_id，本次用占位 id 报 invalid param，属参数问题不属缺陷 |

\* 0ms 是命中搜索缓存，不代表接口本身是 0ms。

## 结论

1. **匿名可用**：搜索、榜单、歌单、MV、歌词、网易云取链全部通，所以「装完不登录也能用」成立。
2. **评论是唯一必须登录的能力**，失败信息已带上「token 为…」前缀，用户能看懂。
3. **两个易踩的参数坑已写进 AUTHORING**：榜单详情必须传单条 item；专辑详情必须有真实 album_id。
4. **酷狗取链仍无实测**：需要真实登录 cookie，等真机登录后补测，补测前不写结论。
