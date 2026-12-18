import Theme from '@ft/theme';
import Color from 'color';

import { palette } from '@/design/tokens/palette';

/**
 * 暖阳设计系统（FreeTune）
 *
 * 视觉基调 = 奶油白底 + 杏橙主色 + 暖棕文字 + 大留白 + 圆角卡片 + 轻阴影。
 * 取自本项目「暖阳」主题设计稿（奶油白 #FBF6EF / 杏橙 #DF7B45 / 暖棕 #3B2E25）。
 * 与「主色铺满 + 直角列表」那一套是两种语言，因此单独沉淀一套 token，
 * 而不是在旧主题上打补丁。
 *
 * 说明：
 * - 这里只放「颜色」，不放 rpx 尺寸。rpx 是动态值，模块级常量会在折叠/旋转后过期，
 *   尺寸一律在组件内实时调用 rpx()。
 * - 所有页面统一从这里取色，换肤/暗色只需改这一处。
 */

export interface IConceptPalette {
    /** 页面顶部渐变（上→中→下） */
    gradient: [string, string, string];
    /** 首页顶部 Banner 渐变（黄昏天空：远天→霞光→暖光→奶白） */
    banner: [string, string, string, string];
    /** 纯色卡片 */
    surface: string;
    /** 玻璃卡片（半透明白） */
    surfaceGlass: string;
    /** 面板 / 弹窗底（比纯白更贴暖阳，避免底部弹层像一张白纸） */
    surfacePanel: string;
    /** 融合型卡片底（半透明，透出暖阳底色，避免纯白框突兀） */
    surfaceFuse: string;
    /** 次级底色（列表 hover / 占位） */
    surfaceMuted: string;
    /** 主文字 */
    text: string;
    /** 次级文字 */
    textSecondary: string;
    /** 三级文字（计数、时间） */
    textTertiary: string;
    /** 强调色（选中态、关键数字） */
    accent: string;
    /** 强调色深一档（按下、渐变终点） */
    accentDeep: string;
    /** 强调色浅底 */
    accentSoft: string;
    /** 强调色上的文字 */
    onAccent: string;
    /** 收藏心形（已收藏态） */
    favorite: string;
    /** 首页三张榜单卡的标识色（飙升/新歌/热歌） */
    rankTrending: string;
    rankNew: string;
    rankHot: string;
    /** -success 提示色（成功 toast / 完成态） */
    success: string;
    /** -warn 提示色（警告 toast / 提醒态） */
    warn: string;
    /** 分割线 */
    divider: string;
    /** 骨架屏底色：比 divider 更实一点，暗色下 0.08 的白几乎看不见 */
    skeleton: string;
    /** 卡片阴影色 */
    shadow: string;
    /** 遮罩层（对话框/面板背后压暗） */
    scrim: string;
    /** 圆形图标按钮底色 */
    iconButtonBg: string;
    /** 底部 Tab 底色 */
    tabBarBg: string;
    /** 封面角标底（深色遮罩，压在复杂封面上） */
    badgeBg: string;
    /** 封面角标文字 */
    badgeText: string;
    /** 渐变按钮（主 CTA） */
    accentGradient: [string, string];
    /** 播放页前景色（叠在模糊封面上，亮色用深棕、暗色用暖白） */
    playerForeground: string;
    /** 播放页顶部蒙层（从半透明底色过渡到页面底色） */
    veilTop: string;
    /** 恒定深色沉浸场景背景（MV 全屏等不随亮/暗主题翻转的页面底色） */
    immersiveBg: string;
    /** 沉浸场景主文字（纯白，压在视频/深色底上） */
    immersiveText: string;
    /** 沉浸场景次级文字（白 72%） */
    immersiveTextSecondary: string;
    /** 沉浸场景蒙层（黑 45%，HUD / 失败遮罩） */
    immersiveScrim: string;
    /** 沉浸场景轻蒙层（黑 35%，菜单/选项底） */
    immersiveScrimSoft: string;
    /** 沉浸场景轨道 / 半透底（白 28%） */
    immersiveTrack: string;
    /** 沉浸场景文字投影（黑 55%，压复杂封面时保证白字可读） */
    immersiveShadow: string;
    /** 沉浸场景次要说明文字（暖灰） */
    immersiveMaskSub: string;
}

/** 亮色：暖阳主基调 */
export const conceptLight: IConceptPalette = {
    gradient: ['#FBE3C6', '#FDF2E3', '#FBF6EF'],
    banner: ['#7FB4C7', '#EFA989', '#F6C9A0', '#FBE3C6'],
    surface: '#FFFFFF',
    surfacePanel: '#FBF3E8',
    surfaceGlass: 'rgba(255,255,255,0.78)',
    surfaceFuse: 'rgba(255,255,255,0.42)',
    surfaceMuted: '#F7EDE1',
    text: '#3B2E25',
    /** 副文字 6.35:1（原 #98836F 只有 3.61，低于 AA 4.5） */
    textSecondary: '#6F5C4A',
    /** 三级文字 4.66:1（原 #BCA996 只有 2.27，白底上几乎看不见） */
    textTertiary: '#84715F',
    accent: '#DF7B45',
    accentDeep: '#C75F38',
    accentSoft: '#FBEBDD',
    /** 强调色上的文字：白字在 #DF7B45 上只有 2.98:1，改为暖棕后 5.6:1（AA 通过）
     *  暖阳设计里「橙底棕字」也比「橙底白字」更贴纸感 */
    onAccent: '#2A1A12',
    favorite: '#E0455A',
    rankTrending: '#C0392B',
    rankNew: '#2E8B57',
    rankHot: '#7E57C2',
    success: '#5C8A4A',
    warn: '#DF7B45',
    divider: 'rgba(150,105,70,0.12)',
    skeleton: 'rgba(150,105,70,0.16)',
    shadow: 'rgba(150,105,70,0.12)',
    scrim: 'rgba(44,29,20,0.50)',
    iconButtonBg: 'rgba(255,255,255,0.82)',
    /** 奶白半透，压在暖阳渐变上不割裂（纯白会显出一条硬色块） */
    tabBarBg: 'rgba(251,244,233,0.94)',
    badgeBg: 'rgba(59,46,37,0.5)',
    badgeText: palette.neutral0,
    accentGradient: ['#E8935F', '#DF7B45'],
    playerForeground: '#5A3A2E',
    veilTop: 'rgba(251,246,239,0.42)',
    immersiveBg: '#0E0B09',
    immersiveText: '#FFFFFF',
    immersiveTextSecondary: 'rgba(255,255,255,0.72)',
    immersiveScrim: 'rgba(0,0,0,0.45)',
    immersiveScrimSoft: 'rgba(0,0,0,0.35)',
    immersiveTrack: 'rgba(255,255,255,0.28)',
    immersiveShadow: 'rgba(0,0,0,0.55)',
    immersiveMaskSub: '#B9AAA0',
};

/** 暗色：暖阳夜间版（深暖棕 + 蜜桃橙，不是简单反色） */
export const conceptDark: IConceptPalette = {
    gradient: ['#3A2A22', '#2C211B', '#211915'],
    banner: ['#4A3B52', '#A85F63', '#E08A5C', '#F0B078'],
    surface: '#322720',
    surfacePanel: '#382B23',
    surfaceGlass: 'rgba(50,39,32,0.82)',
    surfaceFuse: 'rgba(255,255,255,0.06)',
    surfaceMuted: '#3A2D25',
    text: '#F5EADF',
    textSecondary: '#B3A393',
    textTertiary: '#8A7968',
    accent: '#F0A26E',
    accentDeep: '#E0795A',
    accentSoft: 'rgba(240,162,110,0.16)',
    /** 暗色 #F0A26E 上白字仅 2.08:1，深棕 8.05:1 */
    onAccent: '#2A1A12',
    favorite: '#F2707F',
    rankTrending: '#E8615A',
    rankNew: '#63B383',
    rankHot: '#A98BE0',
    success: '#8FBF72',
    warn: '#F0A26E',
    divider: 'rgba(255,255,255,0.08)',
    skeleton: 'rgba(255,255,255,0.20)',
    shadow: 'rgba(0,0,0,0.34)',
    scrim: 'rgba(0,0,0,0.55)',
    iconButtonBg: 'rgba(255,255,255,0.08)',
    tabBarBg: 'rgba(33,25,21,0.94)',
    badgeBg: 'rgba(0,0,0,0.55)',
    badgeText: palette.neutral0,
    accentGradient: ['#F0A26E', '#E0795A'],
    playerForeground: '#F6E4D4',
    veilTop: 'rgba(33,25,21,0.5)',
    immersiveBg: '#0E0B09',
    immersiveText: '#FFFFFF',
    immersiveTextSecondary: 'rgba(255,255,255,0.72)',
    immersiveScrim: 'rgba(0,0,0,0.45)',
    immersiveScrimSoft: 'rgba(0,0,0,0.35)',
    immersiveTrack: 'rgba(255,255,255,0.28)',
    immersiveShadow: 'rgba(0,0,0,0.55)',
    immersiveMaskSub: '#B9AAA0',
};

/**
 * 自定义主题派生色板。
 *
 * 旧实现只按 dark 二选一返回内置两套，用户在「设置→主题→自定义」里选的
 * 那组颜色**完全不会作用到新页面**（只有走 useColors 的老组件变色），
 * 于是同一屏出现两套主色。这里把用户色映射到概念版语义位。
 */
function derivePalette(
    colors: Record<string, string | undefined>,
    dark: boolean,
): IConceptPalette {
    const base = dark ? conceptDark : conceptLight;
    const accent = colors.primary ?? base.accent;
    const text = colors.text ?? base.text;
    const bg = colors.pageBackground ?? base.surface;
    const surface = colors.card ?? base.surface;

    // 强调色上放白字还是深棕字：按强调色亮度自动选，保证 ≥4.5:1
    const onAccent = Color(accent).isLight() ? '#2A1A12' : '#FFFFFF';

    const mixWithBg = (weight: number) =>
        Color(accent).mix(Color(bg), weight).hex();

    return {
        ...base,
        gradient: [mixWithBg(0.86), mixWithBg(0.94), bg],
        surface,
        surfacePanel: Color(surface).mix(Color(bg), 0.06).hex(),
        surfaceGlass: Color(surface).alpha(0.82).toString(),
        surfaceFuse: Color(surface).alpha(0.42).toString(),
        surfaceMuted: Color(text).alpha(0.06).toString(),
        text,
        textSecondary:
            colors.textSecondary ?? Color(text).alpha(0.7).toString(),
        textTertiary: Color(text).alpha(0.42).toString(),
        accent,
        accentDeep: Color(accent).darken(0.18).hex(),
        accentSoft: Color(accent).alpha(0.14).toString(),
        onAccent,
        divider: Color(text).alpha(0.12).toString(),
        skeleton: Color(text).alpha(0.18).toString(),
        iconButtonBg: Color(surface).alpha(0.82).toString(),
        tabBarBg: Color(surface).alpha(0.92).toString(),
        accentGradient: [Color(accent).lighten(0.08).hex(), accent],
        favorite: base.favorite,
        veilTop: Color(bg).alpha(0.42).toString(),
    };
}

/** 取当前主题对应的色板（跟随 App 亮/暗与自定义主题的 dark 判定） */
export function useConceptPalette(): IConceptPalette {
    const theme = Theme.useTheme();
    const custom = !theme.id?.startsWith('p-');
    if (custom) {
        return derivePalette(
            theme.colors as unknown as Record<string, string | undefined>,
            !!theme.dark,
        );
    }
    return theme.dark ? conceptDark : conceptLight;
}

/**
 * 恒定深色沉浸场景固定色（不随亮/暗主题派生）。
 * 供模块级 StyleSheet 直接引用（hook 色板无法在模块顶层取值），
 * 与 `useConceptPalette()` 返回的 immersive* 字段保持同值。
 */
export const immersive = {
    bg: '#0E0B09',
    text: '#FFFFFF',
    textSecondary: 'rgba(255,255,255,0.72)',
    scrim: 'rgba(0,0,0,0.45)',
    scrimSoft: 'rgba(0,0,0,0.35)',
    track: 'rgba(255,255,255,0.28)',
    shadow: 'rgba(0,0,0,0.55)',
    maskSub: '#B9AAA0',
} as const;

/**
 * 旧主题色键 → 概念板字段映射（双轨收口兼容层）。
 *
 * 旧 `useColors` 的 `CustomizedColors` 键逐步并入概念 palette；这里把旧键名
 * 映射到概念板语义位，未命中的键回退主文字，避免裸色/取色悬空。
 * 旧体系退役后，这张映射表可一并移除。
 */
/** 概念板中取值为字符串的字段键（数组渐变/轨道不参与旧键映射） */
type PaletteStringField = {
    [K in keyof IConceptPalette]: IConceptPalette[K] extends string ? K : never;
}[keyof IConceptPalette];

const LEGACY_COLOR_MAP: Record<string, PaletteStringField> = {
    text: 'text',
    textSecondary: 'textSecondary',
    primary: 'accent',
    textHighlight: 'accent',
    pageBackground: 'surface',
    background: 'surface',
    card: 'surface',
    placeholder: 'surfaceMuted',
    surfaceVariant: 'surfaceMuted',
    backdrop: 'surfacePanel',
    appBar: 'surfacePanel',
    notification: 'surfacePanel',
    musicBar: 'surfaceGlass',
    musicBarText: 'text',
    appBarText: 'text',
    tabBar: 'tabBarBg',
    divider: 'divider',
    listActive: 'accentSoft',
    primarySoft: 'accentSoft',
    border: 'divider',
    shadow: 'shadow',
};

/** 按旧主题色键取概念板对应色；未映射键回退主文字色 */
export function mapLegacyColor(
    legacyKey: string | undefined,
    palette: IConceptPalette,
): string {
    const field = legacyKey ? LEGACY_COLOR_MAP[legacyKey] : undefined;
    return field ? palette[field] : palette.text;
}
