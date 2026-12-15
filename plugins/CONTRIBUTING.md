# 音源投稿指南

这个分支只放音源插件，App 本体在主分支。投稿就是往这里提 PR，合并后所有订阅了这个仓库的用户点「更新订阅」就能拿到新版本。

## 一个插件必须满足什么

1. **单文件可运行**：一个 `.js` 文件，能被 `new Function` 编译，不依赖 `require` / `import` / 文件读取。
2. **声明完整**：`platform`、`version`、`appVersion`、`supportedMethods` 与实际实现一致。
3. **成对方法要成对**：
   - 登录：`loginQrCreate` + `loginQrPoll`（微信登录再加 `loginWxCreate` + `loginWxPoll` + `loginByWx`）
   - 榜单：`getTopLists` + `getTopListDetail`
   - 推荐歌单：`getRecommendPlaylistTags`（或 `getRecommendSheetTags`）+ `getRecommendPlaylistsByTag`（或 `getRecommendSheetsByTag`）
   - MV：`getMusicMVs` + `getVideoUrl`
   
   App 安装时会做这项体检，缺一半不拦你安装，但会在安装成功的提示里点名，用户会觉得这个源「半残」。
4. **必须有的两条**：`search`（否则搜索页不会出现你）、`getMediaSource`（否则只能看不能放）。
5. **`idPrefixes` 要声明**：你造的 id 形如 `xx_123`，就在插件里写 `idPrefixes: { xx: '厂商名' }`，否则播放链路的「同厂商换源」和熔断认不出你的曲子。
6. **不写死域名白名单之外的东西**：插件只能请求自己的 API 域名，安装时 App 会把域名清单弹给用户确认。

## 自检

仓库根目录有校验脚本，本地先跑一遍再提 PR：

```bash
node scripts/check-plugin.mjs plugins/你的插件.js
```

它会检查：能否编译、字段是否齐全、`supportedMethods` 是否有对应的函数、有没有超出协议的方法名。

## 提 PR 的步骤

1. fork 本仓库，切到 `sources` 分支；
2. 把插件放到 `plugins/` 下（第三方各家可以按 `plugins/<厂商>/<文件名>.js` 分目录）；
3. 在 `plugins/manifest.json` 的 `packages` 里加一条（`file` 相对 `plugins/` 目录写，不带前缀）：

   ```json
   {
     "platform": "your-lite",
     "id": "your-lite",
     "name": "显示名",
     "version": "1.0.0",
     "file": "your-plugin.js",
     "desc": "一句话说明这个源能干什么",
     "vendors": [{ "id": "your", "name": "厂商名", "abilities": { "search": 1, "play": 1 } }]
   }
   ```

4. 提 PR，标题写「新增 <厂商> 音源」或「修复 <插件名> <问题>」，描述里贴自检脚本输出；
5. 维护者会在真机上跑 `docs/REGRESSION.md` 的第 2、3、4 节（安装 / 登录 / 播放）。

## 版本与兼容

- 改行为就升 `version`（语义化：修 bug 升 patch，加能力升 minor，破坏兼容升 major）。
- `appVersion` 写你能兼容的 App 版本范围，例如 `">=0.1.0"`。范围非法或不满足时 App 会标「版本不兼容」而不是装了个跑不起来的包。
- 不要改别人插件的 `platform`；同厂商多个实现请用不同 `platform`（如 `kugou-lite` / `kg-lite`），App 侧会按厂商家族统一识别。

## 协议细节

完整字段与方法签名见同目录 `PROTOCOL.md`。
