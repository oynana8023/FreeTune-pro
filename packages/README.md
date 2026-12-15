# 音源分包（packages/）

这里是**独立音源分包**，一个平台一个目录，一个目录一个可单独安装的 `.js`。

和主包 `plugins/kugou-lite.js`（夏风Pro）的关系：主包负责酷狗概念版那条主链路（搜索/播放/歌词/评论/MV/榜单/账号/签到）；
分包只做「多一个平台、多一个可选源」，装不装都不影响主包，删掉也不影响主包。

## 为什么要分区

以前一版聚合包把网易云/QQ 的接口、登录、缓存全塞进同一个文件，出问题时只能凭日志猜是哪段代码。
现在拆开，代价是每个平台重复一点工具代码（`cached` / `err` / `paginate`），换来的是：

- **排查定位**：插件名 = 平台名（`xf-netease` / `xf-qq`），日志里 `platform` 字段直接指认是谁报的错；
- **互不污染**：缓存键按平台前缀隔离，一个平台的接口变更不会让另一个平台连带失败；
- **账号独立**：一个平台一份 Cookie/凭据，互不覆盖（App 的 `pluginAccountStore` 按 platform 存）；
- **可单独回滚**：某个分包坏了，卸掉它即可，主包和其它分包照常跑。

**硬规矩**：同一个平台只允许一套实现。酷狗已经由主包独占（含 32 位 hash 映射与概念版签名接口），
分包目录里不再放酷狗，避免「两套酷狗同时在场、谁出链取决于安装顺序」这种坑。

```
packages/
├── manifest.json                 # schema2 清单（贴这个链接就能整包订阅）
├── README.md                     # 本文件
├── netease/netease-source.js     # platform: xf-netease
└── qq/qq-source.js               # platform: xf-qq
```

## 安装方式

三种都行：

1. **整包订阅**：订阅框贴 `https://gitee.com/<owner>/FreeTune-pro/raw/master/packages/manifest.json`
   （清单里 `file` 是相对路径，App 会按清单目录拼绝对地址）；
2. **单文件**：直接贴某个 `.js` 的 raw 地址，或用「本地文件」安装；
3. **压缩包**：把 `packages/` 打包成 zip 导入，内含的 `.js` 会逐个安装。

装完在 `设置 → 插件` 里能看到两个独立包；账号入口按插件实际实现的方法自动出现，不看版本号。

## 每个包的边界（能力矩阵）

| 包 | 搜索 | 播放 | 歌词 | 评论 | 榜单 | 歌单 | 专辑 | 歌手 | 写真 | MV | 登录 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `xf-netease` | 歌曲/专辑/歌手/歌单 | 会员链路 | 原文+翻译 | ✅ | 官方4+特色30 | 分类+推荐 | ✅ | 作品+专辑 | ✅ | ✖ | 扫码（字符串二维码） |
| `xf-qq` | 歌曲/专辑 | Cookie 链路 | 原文（有翻译就用） | ✅ | 官方+特色 | 分类推荐 | ✅ | ✖ | ✖ | ✖ | Cookie |

## 已知缺口（如实记录，不糊弄）

1. **MV 两边都没声明**：网易云 `/api/mv/url`、`/api/v1/mv/url` 现在一律 404；QQ `music.mv.UrlInfo/GetMvUrl` 回 500003。
   硬声明只会让用户点了报错，所以能力位写 0，等接口恢复再补（补的方法在各自文件头注释里）。
2. **QQ 扫码没做**：QQ 扫码必须先拿到 `ptqrshow` 的**图片**和 `qrsig`，而 App 账号页目前只会把
   `qrUrl/qrImage` 当字符串生成二维码，画不了图片。所以 QQ 先走 Cookie 登录（`login: "cookie"`），
   账号页不会出现「点了没反应的扫码按钮」。等 App 支持图片二维码，再补 `loginQrCreate/loginQrPoll`。
3. **QQ 歌手页没声明**：`artist: 0`，因为 QQ 没有稳定的公开「歌手全部歌曲」接口，宁可不出入口。
4. **网易云歌单搜索之外的歌手全部歌曲**：用 `/api/v1/artist/songs?order=hot`，`more=false` 就是最后一页。

## 维护流程（改一个包）

```bash
# 1. 改代码后先过契约校验（0 warning 才算过）
node scripts/check-plugin.mjs packages/netease/netease-source.js
node scripts/check-plugin.mjs packages/qq/qq-source.js

# 2. 重新算 sha256 / size，写回 packages/manifest.json
node -e "const c=require('crypto'),f='packages/netease/netease-source.js',d=require('fs').readFileSync(f);console.log(f,d.length,c.createHash('sha256').update(d).digest('hex'))"

# 3. 只提交分包，不动 App
git add packages && git commit -m "分包: 网易云 1.0.1 …" && git push
```

`packages/` 不在 `check:version` 的守卫范围（守卫只看 `src/ plugins/ android/ scripts/`），
所以**改分包不需要升 App 版本、不需要重编 APK**——这正符合「插件单独交付 `.js`」的规矩。

## 与第三方包的关系

`gitee.com/star_en/freetune-music-sources` 那套（`ne-source` / `qq-source` / `kg-source`）照旧可以直接装，
只是它们的 platform 名不同（`ne-source` / `qq-source`），不会和这里的分包抢同一个 platform。
两边可以共存，能力重复时由 App 的源优先级决定谁先出链。
