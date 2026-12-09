import { useDesktopShell } from "@ft/hooks/useOrientation";
import { currentRouteAtom, ROUTE_PATH } from "@ft/router";
import { atom, useAtomValue } from "jotai";
import React, { createContext, memo, useContext } from "react";
import { StyleSheet, View } from "react-native";

import DesktopSidebar from "./DesktopSidebar";


/** 当前是否为桌面式外框布局（供子页面读取，避免各自重复判断） */
const DesktopShellContext = createContext(false);

/** 子组件：读取当前是否处于桌面外壳布局 */
export function useInDesktopShell(): boolean {
    return useContext(DesktopShellContext);
}

/**
 * 沉浸式页面：播放页 / 歌词页。
 * 这些页面自己实现横屏双栏（左封面 + 右歌词），不套左侧导航栏，
 * 避免导航挤压内容——与同类软件横屏播放器行为一致。
 */
const IMMERSIVE_ROUTES = new Set<string>([
    ROUTE_PATH.MUSIC_DETAIL,
    ROUTE_PATH.LYRIC_DETAIL,
    ROUTE_PATH.MV_DETAIL,
]);

/**
 * 「侧栏是否可见」派生 atom。
 *
 * 关键：DesktopShell 不能直接订阅 currentRouteAtom（路由名 atom）。
 * 否则每点一次侧栏菜单，路由名变化都会让 DesktopShell 重渲染，
 * 进而让作为 children 的 Stack.Navigator 整棵子树参与协调，视觉上像刷新/跳动。
 * 这里派生为 boolean：普通页面之间切换时值恒为 true（Object.is 相等），
 * Jotai 不会通知订阅者，DesktopShell 与 Navigator 完全不重渲染；
 * 只有真正进出播放页/歌词页（沉浸页）时值才翻转。
 */
const sidebarVisibleAtom = atom(get =>
    !IMMERSIVE_ROUTES.has(get(currentRouteAtom)),
);

interface IProps {
    /** Stack.Navigator 等主内容 */
    children: React.ReactNode;
}

/**
 * 桌面式布局外壳（FreeTune 横屏 / 平板 / 电脑模式）
 *
 * 竖屏 / 小屏：只渲染内容区（侧栏为 null），保持竖屏单栏。
 * 宽屏：左侧常驻 DesktopSidebar + 右侧内容区；
 *       当焦点路由是播放页/歌词页时，隐藏侧栏让内容全屏（页面内部再做双栏）。
 *
 * 【关键】无论竖屏/横屏/播放页，children 永远挂在同一层级、同一父节点下，
 * 只切换 sideBar 是否为 null。这样路由切换/横竖屏切换时 Navigator 不会被
 * 卸载重建，导航栈与页面状态得以保留。
 *
 * 放在 NavigationContainer 内部、Stack.Navigator 外层。
 * 【重要】此位置没有 navigator context，绝不能调用 useNavigationState /
 * useNavigation（会拿到 undefined state 并崩溃）。当前焦点路由改由
 * NavigationContainer 的 onStateChange 写入 currentRouteAtom，这里读取 atom。
 */
function DesktopShell({ children }: IProps) {
    const desktop = useDesktopShell();
    const sidebarVisible = useAtomValue(sidebarVisibleAtom);

    const showSidebar = desktop && sidebarVisible;

    return (
        <DesktopShellContext.Provider value={showSidebar}>
            <View style={styles.root}>
                {showSidebar ? <DesktopSidebar /> : null}
                <View style={styles.content}>{children}</View>
            </View>
        </DesktopShellContext.Provider>
    );
}

// 稳定引用：父级重渲染时不重复渲染整个外壳（children 由 NavigationContainer 提供）
export default memo(DesktopShell);

const styles = StyleSheet.create({
    root: {
        flex: 1,
        flexDirection: "row",
    },
    content: {
        flex: 1,
        // 内容区最小保护，避免极窄窗口把内容压没
        minWidth: 0,
    },
});
