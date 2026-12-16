# 暖阳 UI 规范（FreeTune 概念版）

> 所有颜色只允许来自 `src/ft/tokens/conceptTokens.ts`（concept 页面）
> 或 `src/ft/theme/index.ts`（legacy 页面）。新增硬编码色值一律不接受。

## 1. 颜色 Token

| 用途 | Token | 亮色值 | 说明 |
|---|---|---|---|
| 页面底 | `gradient` | `#FBF6EF → #F7EBDD → #FBF6EF` | 顶部渐变，不再单用纯白 |
| 卡片 | `surface` / `surfaceFuse` | `#FFFDF9` / `rgba(255,255,255,0.42)` | 实卡 / 融合卡 |
| 玻璃 | `surfaceGlass` | `rgba(255,255,255,0.78)` | 播放条、浮层统一 0.78 |
| 主文字 | `text` | `#3B2E25` | 暖棕，不用纯黑 |
| 次文字 | `textSecondary` | `#6B5546` | |
| 三级文字 | `textTertiary` | `#9A8271` | 计数、时间 |
| 主色 | `accent` | `#DF7B45` | 杏橙 |
| 主色深 | `accentDeep` | `#C75F38` | 按下、渐变终点 |
| 主色浅底 | `accentSoft` | `rgba(240,162,110,0.16)` | chip / 高亮卡 |
| **主色上的文字** | `onAccent` | `#2A1A12` | **禁止白字压橙底**（2.98:1 不达标） |
| 成功/警告 | `success` / `warn` | `#5F8F5B` / `#D08A3E` | |
| 分割线 | `divider` | `rgba(150,105,70,0.12)` | hairline |
| 遮罩 | `scrim` | `rgba(44,29,20,0.50)` | |

对比度：`onAccent` 压 `accent` 为 5.6:1（AA 通过）；白字压橙底 2.98:1（不通过），
因此所有实心橙底按钮/胶囊/分段选中态，文字一律 `palette.onAccent`。

## 2. 触控

- 可点区域最小 44×44dp：图标按钮用 `rpx(88)` 直径（≈44dp），或 `hitSlop ≥ 8`。
- 列表行高 `rpx(120)`，行内主标题 30rpx、副标题 24rpx。
- 圆角：卡片 24rpx、面板 28rpx、胶囊 999rpx；不要混用 8/12/16 的零散圆角。

## 3. 层级

- 页面背景 = `ConceptBackground`
- 卡片 = `surfaceFuse` + `divider` hairline + 无重阴影（阴影只给播放条 / 浮动面板）
- 浮层 = `surfaceGlass`（0.78）+ `scrim` 遮罩

## 4. 允许的例外面（写死也不改）

- **视频播放器 / 海报编辑器 / 封面流**：底色是视频画面或用户图片，前景必须固定为白 / 近白（`#FFFFFF`、`#F4EDE4`），不能跟随亮暗主题反转，否则暗底白字会变成暗底暗字。
- **取色器 / 自定义主题**：本身就是颜色数据，必须接受任意色值。
- **渐变资产**：`mvDetail` 的暗场 `#0E0B09` 等属于媒体场景底色，不是主题色。

除以上三类，其余页面新增色值一律用 token；`node scripts/audit-ui.mjs` 会把它们列出来。

## 5. 自查命令

```bash
npx tsc --noEmit
npx eslint src/ft/pages src/ft/components --ext .ts,.tsx
node scripts/audit-ui.mjs   # 统计硬编码色值 / 缺 hitSlop 的 Pressable
```

## 6. 键盘与弹层（0.1.23 起强制）

- **面板背景 = `surfacePanel`**（亮 `#FBF3E8` / 暗 `#382B23`），不要再给底部弹层用 `surface` 纯白；
  输入框底色 = `surfaceMuted` + `divider` hairline，文字 `text`，占位 `textTertiary`。
- **所有底部面板统一由 `PanelBase` 处理键盘**：监听 `keyboardDidShow/Hide`，
  面板整体上移键盘高度，并把高度限制在「键盘上方剩余空间」；禁止在面板里再嵌 `KeyboardAvoidingView`。
  顶部定位面板（歌词搜索）改为给内容加 `paddingBottom = 键盘高度`。
- **页面级输入**：本项目 targetSdk 36 + `edgeToEdgeEnabled=true`，Android 的 `adjustResize` 不生效，
  含输入框的页面必须自己包一层 `KeyboardAvoidingView behavior="padding"`（插件账号页、歌词编辑器已改）。
- **对话框**：居中卡片按键盘高度一半上移，背景同样用 `surfacePanel`；带输入框的对话框
  （定时关闭、插件订阅）输入容器不得再用 `colors.card`。
- 新增任何 `TextInput` 前先回答两个问题：父容器是谁、键盘弹起时它靠什么让位。答不出就不要写。

## 7. 横屏模板（0.1.24 起）

横屏不是「把竖屏拉宽」，凡是依赖竖向滚动的整页结构，必须单独给横屏布局。

- **弹层 / 菜单**：横屏统一为居中的浮动卡片，而不是贴底全宽 sheet。
  宽度 `min(46vw, 460dp)`，高度 `min(88vh, max(请求高度, 70vh))`，四角 28rpx、上下居中；
  菜单类（歌曲三点菜单）用两列 `numColumns=2`，不做单列拉长。
- **分享海报**：横屏强制横版画布（1200×675，16:9），左边预览、右边选项两栏；
  横屏下隐藏「竖版/横版」切换，避免出现「选了竖版但导出仍是横版」的假选项。
- **播放页 / 歌词页**：左封面 + 右歌词双栏（已有实现，横屏不再叠加竖屏头部）。
- **页面列表**：宽屏页用 `MAX_CONTENT_WIDTH` 限宽居中；网格用 breakpoint 决定列数，不允许一行拉满。
- 新增页面时必须分别在竖屏与横屏各看一遍：若横屏只是竖屏的等比放大，就是没做横屏模板。
