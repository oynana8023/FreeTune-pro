# FreeTune-sources · 音源仓库

这里只放**音源插件**（`.js`）和清单，不包含 App 的任何代码。App 是空壳，只认协议；
所有联网、解析、签名、取链、登录都在这个仓库里，改音源不用重编 App。

## 订阅（就一条地址）

把下面这个地址贴进 App 的「插件 → 添加订阅」（注意带 `/tree/sources`）：

```
https://github.com/oynana8023/FreeTune-pro/tree/sources
```

App 会自动读本分支的 `plugins/manifest.json`，按清单顺序安装全部包；以后本分支升版本，
App 里点「更新全部 / 更新订阅」即可在线更新（比版本号，不需要重装 APK）。

> 为什么是分支而不是独立仓库：音源与本仓库的 main 分支（App 代码）在**同一仓库的不同分支**，
> 目录树完全独立，main 分支里已经不剩任何音源文件；订阅时认 `tree/<branch>`，所以一条地址就够。

也可以用单个文件的 raw 地址直接装，或用「本地文件」导入。

## 目录

```
FreeTune-sources/
├── manifest.json             # 根清单（App 找不到 plugins/manifest.json 时的兜底）
├── plugins/
│   ├── manifest.json         # 真正的订阅清单（三行就能看出每个包版本/文件/sha256）
│   ├── PROTOCOL.md           # 插件协议（v1 / v2）
│   ├── kugou-lite.js         # 夏风Pro（platform: kugou-lite）酷狗主链路
│   ├── netease/netease-source.js  # platform: xf-netease
│   ├── qq/qq-source.js            # platform: xf-qq
│   └── examples/example-lite.js   # 最小可跑示例
├── scripts/check-plugin.mjs  # 契约校验器（不联网、不写盘）
└── scripts/doctor.mjs        # 音源探针（联网，逐能力打一条真实请求并输出表格）
```

一个平台一套实现，平台之间互不影响：某个包坏了，把它卸掉，其它照跑。
账号也按 platform 各存一份（网易扫码、QQ Cookie），不会互相覆盖。

## 当前包

| 包 | platform | 版本 | 能力 | 登录 |
|---|---|---|---|---|
| 夏风Pro | `kugou-lite` | 3.5.2 | 酷狗主链路：搜索/播放/歌词/评论/MV/榜单/歌单/专辑/歌手写真/签到 · 导入/导出/歌词搜索 | 扫码 + 微信扫码 |
| 网易云音源 | `xf-netease` | 1.1.2 | 搜索(歌曲/专辑/歌手/歌单)/播放/歌词含翻译/评论/榜单/歌单/专辑/歌手作品与写真 · 导入/导出/歌词搜索 | 扫码（字符串二维码） |
| QQ音乐音源 | `xf-qq` | 1.1.1 | 搜索(歌曲/专辑)/播放/歌词/评论/榜单/歌单分类/专辑 · 导入/导出/歌词搜索 | Cookie |

## 出问题先跑探针（doctor）

「我这边 QQ 什么都没有」这类反馈，先别改代码——先用探针分清是「没装对」还是「被源站拦了」：

```bash
node scripts/doctor.mjs            # 表格输出，全部通过退出码 0
node scripts/doctor.mjs --vendor qq
node scripts/doctor.mjs --json doctor.json   # 结果落盘，方便贴给别人
```

探针会逐项打印 HTTP 状态、条数、耗时；未登录时「取链为空」会标成 `skip`（预期），不算失败。

已知缺口（写在代码注释里，不假装支持）：

- QQ 的歌手搜索 / 歌单搜索当前接口只回歌曲列表，能力矩阵里如实写 0，不显示点了会报错的入口；
- QQ MV 接口 500003，未声明 MV；
- 播放列表导出没有直链（直链有时效且依赖登录），`m3u` 只带元信息，清单用 `txt/json`。

## 改动与发布流程

```bash
# 1. 改完之后先过契约校验（必须 0 warning）
node scripts/check-plugin.mjs plugins/kugou-lite.js
node scripts/check-plugin.mjs plugins/netease/netease-source.js
node scripts/check-plugin.mjs plugins/qq/qq-source.js

# 2. 升版本号 + 重算 sha256/size，写进 plugins/manifest.json
node -e "const c=require('crypto'),fs=require('fs');['plugins/kugou-lite.js','plugins/netease/netease-source.js','plugins/qq/qq-source.js'].forEach(f=>{const d=fs.readFileSync(f);console.log(f,d.length,c.createHash('sha256').update(d).digest('hex'))})"

# 3. 提交即发布；App 端「更新订阅」就能拿到
git add -A && git commit -m "feat: …" && git push
```

规则：

- **版本号必须升**：App 与已装版本比对后才更新；只改代码不升版本 = 用户永远收不到；
- **文件名/路径不能挪**：已装记录的是绝对 raw 地址，挪了会 404、更新静默失败；
- **sha256 要同步**：清单带 sha256 时 App 先校验再装，不匹配直接判失败并保留旧版本；
- **CI 会挡**：每次 push 自动跑全部包的契约校验 + 清单字段一致性检查（见 `.github/workflows/check.yml`）。

## 边界

- 不破解付费曲：需要 VIP/付费的曲目一律抛 `AUTH_REQUIRED`，让用户登录或换源；
- 不内置凭据：所有 Cookie/Token 由 App 登录流程写入插件变量；
- 不声明做不到的能力：接口挂了（如当前网易云/QQ 的 MV 地址接口）就把能力位写 0，
  入口直接不显示，而不是点了报错；
- 当前已知缺口见 `plugins/manifest.json` 各包 `desc` 与各文件头注释（MV、QQ 扫码）。

## 协议

完整协议（能力方法、返回结构、错误码、schema2/vendors、登录四方法）见 `plugins/PROTOCOL.md`。
写新源照着 `plugins/examples/example-lite.js` 抄骨架即可。
