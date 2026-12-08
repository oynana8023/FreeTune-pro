import rpx from "@ft/utils/rpx";
import { ViewStyle, StyleSheet } from "react-native";

import { breakpoints } from "@/design/tokens/breakpoints";

/**
 * 设计 Token（FreeTune · 概念版风格）
 *
 * 参考酷狗概念版的视觉语言：玻璃拟态、通透、圆润、克制、留白。
 * 目标是把散落在各页面的魔法数字收敛为统一的设计变量，
 * 让界面更简洁一致，并为折叠屏/阔直板/小屏外屏的响应式留出空间。
 *
 * 说明：概念版的“玻璃感”核心是【半透明底色 + 细边框 + 柔和阴影 + 大圆角】。
 * 本 token 用这些组合模拟玻璃质感，不引入新依赖，保证零构建风险；
 * 若后续引入 expo-blur，可在 glassSurface 上叠加 BlurView 增强。
 */

/** 圆角体系 */
export const radius = {
    xs: rpx(8),
    sm: rpx(12),
    md: rpx(20),
    lg: rpx(28),
    xl: rpx(36),
    pill: rpx(999),
} as const;

/** 间距体系（基于 4 的倍数，单位 rpx） */
export const spacing = {
    xxs: rpx(4),
    xs: rpx(8),
    sm: rpx(12),
    md: rpx(16),
    lg: rpx(24),
    xl: rpx(32),
    xxl: rpx(48),
} as const;

/** 透明玻璃层级：数值越小越通透 */
export const glassAlpha = {
    subtle: 0.06,
    soft: 0.12,
    base: 0.18,
    strong: 0.28,
} as const;

/**
 * 玻璃卡片基础样式工厂
 * @param tint 表面色（浅色模式用 #FFFFFF，深色模式用 #FFFFFF 低透明显得透亮）
 * @param alpha 透明度，用 glassAlpha 里的层级
 */
export function glassSurface(
    tint: string,
    alpha: number = glassAlpha.base,
): ViewStyle {
    return {
        backgroundColor: tintAlpha(tint, alpha),
        borderRadius: radius.lg,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: "rgba(255,255,255,0.18)",
        overflow: "hidden",
    };
}

/** 柔和阴影（概念版-style，低对比、大扩散） */
export const softShadow: ViewStyle = {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: rpx(6) },
    shadowOpacity: 0.08,
    shadowRadius: rpx(18),
    elevation: 6,
};

/** 玻璃卡片 + 阴影的完整组合 */
export function glassCard(tint: string, alpha?: number): ViewStyle {
    return { ...glassSurface(tint, alpha), ...softShadow };
}

/** 把 #RRGGBB 色值转为带透明度的 rgba 字符串 */
export function tintAlpha(hex: string, alpha: number): string {
    const clean = hex.replace("#", "");
    if (clean.length !== 6) return hex;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * 宽屏内容最大宽度（固定 dp，不随 rpx 失真）。
 *
 * rpx() 以窗口「短边」为基准：手机横屏时短边变成屏高，若用它算最大宽度，
 * 上限会随横竖屏跳变，横屏下内容要么被拉满、要么莫名留白——这正是
 * 「竖屏布局硬拉成横条」的元凶之一。这里改用固定 dp：
 *   - 竖屏手机宽度通常 < 600dp，此值不触发，行为与改动前一致；
 *   - 横屏 / 折叠展开 / 平板宽度超过 880dp 时，内容收拢到中心 880dp 内，
 *     左右留白均匀，观感与平板/桌面一致。
 */
export const MAX_CONTENT_WIDTH = 880;

/**
 * 底部面板（底部弹层 / 抽屉）在宽屏下的最大宽度。
 * 手机端保持满宽贴边；平板与桌面把弹层收窄居中，避免一整排控件横跨两米宽。
 */
export const PANEL_MAX_WIDTH = 560;

/**
 * 双栏容器最大宽度（固定 dp）。播放页/歌词页横屏时左封面 + 右歌词并排，
 * 容器需要比单栏更宽，否则每栏被挤窄。横屏手机约 800dp 宽（< 此值不生效，
 * 双栏铺满屏），平板/折叠大屏超过 1600dp 时收拢居中，避免单栏过宽。
 */
export const MAX_DUAL_PANE_WIDTH = 1600;

/**
 * 桌面/平板式左侧导航栏宽度（固定 dp，不随 rpx 短边基准失真）。
 * 参考同类音乐软件横屏/平板版：左侧是常驻的分组导航 + 歌单列表 + 底部迷你播放条。
 * 低于 DESKTOP_SHELL_MIN_WIDTH 的窗口不做桌面式改造，保持竖屏单栏。
 */
export const DESKTOP_SIDEBAR_WIDTH = 232;
/**
 * 启用桌面式布局的最小窗口宽度（dp）
 *
 * 数值不在本文件写死：取 `@/design/tokens/breakpoints` 的唯一源，
 * 保证 DesktopShell 与 useIsWideLayout 判的是同一个数。
 */
export const DESKTOP_SHELL_MIN_WIDTH = breakpoints.desktopShellMinWidth;

/**
 * 网格卡片间距（固定 dp，不随 rpx 短边基准缩小）。
 *
 * 推荐歌单 / 榜单 / 搜索歌单结果都是「列宽 = 100% / 列数」的网格，
 * 若卡片自身不带 gutter，横屏下 rpx(16) 只有约 11dp，视觉上几乎贴在一起。
 * 统一用固定 12dp：卡片左右各占 6dp，相邻卡片间距 12dp，竖屏横屏一致。
 */
export const GRID_GUTTER = 12;

/**
 * 底部播放条（MusicBar）占位高度，单位 rpx（设计稿单位，不是 dp）。
 *
 * MusicBar 内部是 124rpx 高胶囊 + 6rpx 上留白 + 10rpx 下留白，合计 140rpx；
 * 再留 10rpx 呼吸感 → 150rpx。页面列表用 `paddingBottom: rpx(MUSIC_BAR_RESERVE)` 让最后一项
 * 能滚出播放条，不被胶囊压住。这里只存 rpx 数值，页面调用时才换算，
 * 避免像 radius/spacing 那样在模块加载时把尺寸定死。
 */
export const MUSIC_BAR_RESERVE = 150;

export default {
    radius,
    spacing,
    glassAlpha,
    glassSurface,
    glassCard,
    softShadow,
    tintAlpha,
    MAX_CONTENT_WIDTH,
    MAX_DUAL_PANE_WIDTH,
    DESKTOP_SIDEBAR_WIDTH,
    DESKTOP_SHELL_MIN_WIDTH,
    GRID_GUTTER,
    MUSIC_BAR_RESERVE,
};
