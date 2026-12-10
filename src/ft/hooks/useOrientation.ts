import { useHinge } from "@ft/native/duoHinge";
import { DESKTOP_SHELL_MIN_WIDTH } from "@ft/tokens/uiTokens";
import { refreshWindowSize } from "@ft/utils/rpx";
import { atom, useSetAtom } from "jotai";
import { useEffect } from "react";
import { useWindowDimensions } from "react-native";

import { breakpoints } from "@/design/tokens/breakpoints";

/**
 * 屏幕形态 / 断点系统（FreeTune 改造）
 *
 * 【兼容】default 导出 useOrientation() 仍返回 "vertical" | "horizontal"，
 *   全项目既有判断（orientation === "horizontal"）零改动继续可用。
 * 【新增】基于 useWindowDimensions 的响应式断点，为折叠屏 / 阔直板 / 小屏外屏
 *   提供布局依据，替代“仅凭宽<高判断方向”的粗糙逻辑。
 *
 * 断点采用 Material Design 窗口尺寸类：
 *   compact  < 600dp  ：普通手机竖屏、折叠外屏、小屏外屏
 *   medium   600~840dp：大屏手机、阔直板、折叠内屏展开、手机横屏
 *   expanded >= 840dp ：平板、折叠屏完全展开、分屏大窗口
 */

export type Orientation = "vertical" | "horizontal";
export type Breakpoint = "compact" | "medium" | "expanded";

/** 与 iOS UISizeClass 对齐的尺寸类：compact（紧凑）/ regular（标准） */
export type SizeClass = "compact" | "regular";
/** 横向/纵向两个轴的 Size Class，等价 iOS 的 horizontal/vertical size class */
export interface SizeClasses {
    horizontal: SizeClass;
    vertical: SizeClass;
}

/** 阈值只在 @/design/tokens/breakpoints 定义一次，这里只是取别名 */
const COMPACT_MAX = breakpoints.compactMax;
const MEDIUM_MAX = breakpoints.mediumMax;
/** 小屏外屏阈值（<360dp）：折叠外屏、阔折叠外屏、老旧小屏机型 */
const SMALL_OUTER_MAX = 360;

/** 横竖屏 atom（保留，供外部读取单次快照 / 兼容既有订阅） */
const orientationAtom = atom<Orientation>("vertical");

/** 依据宽高得出方向：保持上游语义，同时用断点修正“阔屏竖持”的误判 */
function resolveOrientation(width: number, height: number): Orientation {
    // 宽度达到 medium 且宽高比接近 1（折叠内屏/阔直板竖持）时，提供横向布局空间
    const ratio = width / height;
    // 折叠内屏竖持（900×1000）原来会被判成横屏，顶栏/面板全按横屏压缩。
    // 补一条「确实比宽更矮」才给横向，竖持一律按竖屏。
    if (width >= MEDIUM_MAX && ratio > 0.75 && height < width) {
        return "horizontal";
    }
    return width < height ? "vertical" : "horizontal";
}

/** 依据宽度得出断点 */
export function resolveBreakpoint(width: number): Breakpoint {
    if (width < COMPACT_MAX) return "compact";
    if (width < MEDIUM_MAX) return "medium";
    return "expanded";
}

/**
 * 监听尺寸变化并同步 orientation atom。
 * 供 BootstrapComponent 在根组件调用一次，保持 atom 与最新尺寸一致。
 */
export function useListenOrientationChange() {
    const dimensions = useWindowDimensions();
    const { width, height } = dimensions;
    const setOrientationAtom = useSetAtom(orientationAtom);

    useEffect(() => {
        setOrientationAtom(resolveOrientation(width, height));
        // 同步给 rpx 纯函数缓存：折叠展开/分屏/旋转后，全项目 rpx() 立即按新尺寸计算。
        // 这样尺寸的唯一真源是 useWindowDimensions（RN 官方响应式 API），
        // rpx.ts 里模块级的 Dimensions.get 仅作为首帧兜底，不再是写死的陈旧值。
        refreshWindowSize(dimensions);
    }, [width, height, dimensions, setOrientationAtom]);
}

/** 默认导出：当前方向（兼容既有用法），基于 useWindowDimensions 实时计算 */
export default function useOrientation(): Orientation {
    const { width, height } = useWindowDimensions();
    return resolveOrientation(width, height);
}

/** 当前断点：compact / medium / expanded */
export function useBreakpoint(): Breakpoint {
    const { width } = useWindowDimensions();
    return resolveBreakpoint(width);
}

/**
 * 是否为「桌面式」宽屏（有常驻侧栏的那种）
 *
 * 直接复用 useDesktopShell 的结论，而不是各算一遍宽度：
 * 页面限宽、切页动画、侧栏三者必须同一个答案，否则 720 附近的窗口会出现
 * 「页面按宽屏限宽、侧栏却没出现」（或反过来）。帐篷姿态下侧栏会关掉，
 * 此时页面也应退回单栏，故一并继承该判断。
 */
export function useIsWideLayout(): boolean {
    return useDesktopShell();
}

/** 实时窗口尺寸（响应式） */
export function useWindowSize() {
    const { width, height } = useWindowDimensions();
    return { width, height };
}

/**
 * Size Class（对齐 iOS UISizeClass 语义，双端通用）。
 *
 * 规则（阈值沿用 iOS HIG：600pt 为 compact/regular 分界）：
 *   - horizontal >= 600dp → regular，否则 compact
 *   - vertical   >= 600dp → regular，否则 compact
 *
 * 折叠屏内屏展开（约 700~900dp 宽）天然得到 Regular+Regular，
 * 与 iPhone Duo「内屏展开为 Regular+Regular」的系统语义一致，
 * 因此上层布局判断应优先用 Size Class，而非设备型号或方向。
 */
export function useSizeClass(): SizeClasses {
    const { width, height } = useWindowDimensions();
    return {
        horizontal: width >= COMPACT_MAX ? "regular" : "compact",
        vertical: height >= COMPACT_MAX ? "regular" : "compact",
    };
}

/** 是否为小屏外屏（宽度 < 360dp）：折叠外屏 / 小屏机型，需专门的紧凑布局 */
export function useIsSmallOuterScreen(): boolean {
    const { width } = useWindowDimensions();
    return width < SMALL_OUTER_MAX;
}

/**
 * 是否处于阔直板（portrait 但接近方形，如 16:10 阔屏直板机）。
 * 宽高比 0.75~1.0 且宽度达 medium：可用宽度充裕，适合双栏/宽布局。
 */
export function useIsWidePortrait(): boolean {
    const { width, height } = useWindowDimensions();
    const ratio = width / height;
    return width >= COMPACT_MAX && ratio > 0.75 && ratio <= 1;
}

/**
 * 是否采用“播放页双栏”布局。
 *
 * 触发条件（任一满足）：
 *   - 处于横屏（保留上游横屏双栏语义）
 *   - 宽度达到 medium/expanded 断点（折叠内屏展开、平板、分屏大窗口）
 *
 * 说明：折叠屏内屏竖持时，用 useOrientation 判断仍是“竖屏”，
 * 但可用宽度其实很充裕，双栏能同时呈现封面与歌词，正是折叠屏的价值所在。
 * 因此这里以“宽度断点”为主判据，而非只看方向。
 */
export function useDualPane(): boolean {
    const orientation = useOrientation();
    const breakpoint = useBreakpoint();
    return orientation === "horizontal" || breakpoint !== "compact";
}

/**
 * 折叠形态布局建议（综合尺寸类 + 铰链姿态）
 *
 *   compact  ：单栏，普通手机 / 折叠外屏
 *   dualPane ：双栏，折叠内屏展开 / 平板 / 分屏 / 阔直板
 *   tabletop ：半折（帐篷）模式。此时设备立在桌面，下屏朝下不便阅读，
 *              可用高度被压缩，稳妥退回单栏，由上层决定上下分区。
 *
 * 说明：铰链信息依赖原生模块 FTDuoModule，未集成时 `useHinge()` 恒为 null，
 * 本函数自动退化为纯尺寸类判断，行为与 `useDualPane()` 一致，零副作用。
 */
export type FoldLayout = "compact" | "dualPane" | "tabletop";

export function useFoldableLayout(): FoldLayout {
    const dualPane = useDualPane();
    const hinge = useHinge();

    // 部分展开且未接近完全展开 → 视为半折/帐篷姿态
    if (hinge?.status === "partiallyOpen" && hinge.angle < 160) {
        return "tabletop";
    }

    return dualPane ? "dualPane" : "compact";
}

/**
 * 是否启用「桌面式外框布局」（左侧常驻导航栏 + 右侧内容区 + 底部播放条）。
 *
 * 与 useDualPane 的区别：
 *   - useDualPane 管的是「播放页/歌词页」内部的封面/歌词双栏；
 *   - useDesktopShell 管的是「整个 App 外壳」——首页、我的、榜单、搜索等
 *     所有页面共用一套左侧导航，对齐同类软件横屏/平板/电脑端布局。
 *
 * 触发条件是窗口宽度 >= DESKTOP_SHELL_MIN_WIDTH（横屏手机 / 折叠内屏 /
 * 平板 / 电脑），帐篷模式（铰链半开）下主动关闭，避免导航被折痕遮挡。
 */
export function useDesktopShell(): boolean {
    const { width, height } = useWindowDimensions();
    const hinge = useHinge();
    const tabletop = hinge?.status === "partiallyOpen" && hinge.angle < 160;
    // 高度也要够：横屏手机常见 915×412，宽度过了 720 但高度只有 412，
    // 硬塞 232dp 侧栏后内容区只剩 683dp 且纵向更挤，属于「矮窗」而非桌面。
    // 矮窗统一退回「无侧栏 + 限宽单栏」，与 breakpoints.compactHeight 同一判据。
    const tallEnough = height >= breakpoints.compactHeight;
    return width >= DESKTOP_SHELL_MIN_WIDTH && tallEnough && !tabletop;
}
