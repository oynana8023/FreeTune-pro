import Text from "@ft/base/appText";
import FastImage from "@ft/base/fastImage";
import Icon, { IIconName } from "@ft/base/icon";
import { useI18N } from "@ft/i18n";
import { currentRouteAtom, navigateTo, ROUTE_PATH } from "@ft/router";
import { ImgAsset } from "@ft/tokens/assetsConst";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { hapticTap } from "@ft/utils/haptics";
import rpx from "@ft/utils/rpx";
import { musicIsPaused } from "@ft/utils/trackUtils";
import { useAtom, useAtomValue } from "jotai";
import React, { memo, useEffect, useRef, useState } from "react";
import {
    Pressable,
    ScrollView,
    StyleSheet,
    View,
    useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";


import TrackPlayer, { useCurrentMusic, useMusicState } from "@/compat/trackPlayer";
import { breakpoints } from "@/design/tokens/breakpoints";


import { sidebarCollapsedAtom, setSidebarCollapsed } from "./sidebarAtom";

import type { ILanguageData } from "@ft/types/core/i18n";

interface INavItem {
    key: string;
    /** i18n key，渲染时再翻译，切换语言即时生效 */
    labelKey: keyof ILanguageData;
    icon: IIconName;
    route: string;
}

interface INavGroup {
    title: keyof ILanguageData;
    items: INavItem[];
}

/** 侧边栏导航分组，对齐同类软件横屏/桌面版的「发现 / 我的音乐」结构 */
const NAV_GROUPS: INavGroup[] = [
    {
        title: "sidebar.discover",
        items: [
            {
                key: ROUTE_PATH.HOME,
                labelKey: "sidebar.discoverMusic",
                icon: "home-outline",
                route: ROUTE_PATH.HOME,
            },
            {
                key: ROUTE_PATH.TOP_LIST,
                labelKey: "sidebar.rank",
                icon: "trophy",
                route: ROUTE_PATH.TOP_LIST,
            },
            {
                key: ROUTE_PATH.RECOMMEND_SHEETS,
                labelKey: "home.recommendSheet",
                icon: "fire-outline",
                route: ROUTE_PATH.RECOMMEND_SHEETS,
            },
            {
                key: ROUTE_PATH.SEARCH_PAGE,
                labelKey: "common.search",
                icon: "magnifying-glass",
                route: ROUTE_PATH.SEARCH_PAGE,
            },
        ],
    },
    {
        title: "sidebar.myMusic",
        items: [
            {
                key: ROUTE_PATH.LOCAL,
                labelKey: "home.localMusic",
                icon: "folder-music-outline",
                route: ROUTE_PATH.LOCAL,
            },
            {
                key: ROUTE_PATH.DOWNLOADING,
                labelKey: "sidebar.downloading",
                icon: "arrow-down-tray",
                route: ROUTE_PATH.DOWNLOADING,
            },
            {
                key: ROUTE_PATH.HISTORY,
                labelKey: "sidebar.history",
                icon: "clock-outline",
                route: ROUTE_PATH.HISTORY,
            },
            {
                key: ROUTE_PATH.MUSIC_TIMELINE,
                labelKey: "sidebar.timeline",
                icon: "circle-stack",
                route: ROUTE_PATH.MUSIC_TIMELINE,
            },
            {
                key: ROUTE_PATH.MY_SHEETS,
                labelKey: "home.myPlaylists",
                icon: "folder-music-outline",
                route: ROUTE_PATH.MY_SHEETS,
            },
            {
                key: ROUTE_PATH.STARRED_SHEETS,
                labelKey: "home.starredPlaylists",
                icon: "heart-outline",
                route: ROUTE_PATH.STARRED_SHEETS,
            },
            {
                key: ROUTE_PATH.SETTING_HOME,
                labelKey: "common.setting",
                icon: "cog-8-tooth",
                route: ROUTE_PATH.SETTING_HOME,
            },
        ],
    },
];

/**
 * 桌面式左侧导航栏（FreeTune 桌面/平板/横屏布局）
 *
 * 【可折叠】两种形态：
 *  - 展开态（约 200dp）：暖阳黑猫 logo + 名字 + 分组文字导航 + 底部迷你播放条
 *  - 折叠态（约 64dp）：只保留居中图标，文字/分组标题隐藏，底部播放条收成封面+播放键
 *  点顶部折叠按钮切换，状态持久化；折叠态点击任一图标可直接跳转，长按/点折叠键展开看文字。
 *
 * 顶部页面标题栏（AppBar/NavBar）独立于本侧栏，永久保持极窄，与此折叠态无关。
 */
/**
 * 单个导航项：高亮状态在这里局部订阅 currentRouteAtom。
 * 折叠态下只渲染图标并居中。
 */
const NavItem = memo(function NavItemInner({
    item,
    collapsed,
}: {
    item: INavItem;
    collapsed: boolean;
}) {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const label = t(item.labelKey);
    const currentRoute = useAtomValue(currentRouteAtom);
    const active = currentRoute === item.key;
    const color = active ? palette.accent : palette.textSecondary;

    return (
        <Pressable hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={collapsed ? label : undefined}
            accessibilityState={{ selected: active }}
            onPress={() => {
                if (!active) {
                    hapticTap();
                }
                navigateTo(item.route as any);
            }}
            style={({ pressed }) => [
                styles.navItem,
                collapsed && styles.navItemCollapsed,
                active && { backgroundColor: palette.accentSoft },
                { opacity: pressed ? 0.6 : 1 },
            ]}>
            <Icon name={item.icon} size={rpx(36)} color={color} />
            {!collapsed ? (
                <Text numberOfLines={1} style={[styles.navLabel, { color }]}>
                    {label}
                </Text>
            ) : null}
        </Pressable>
    );
});

function DesktopSidebar() {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const insets = useSafeAreaInsets();
    const [collapsed, setCollapsed] = useAtom(sidebarCollapsedAtom);
    // 矮窗（手机横屏 412dp 高）默认收成图标栏：宽度让给内容，导航仍常驻
    const { height: viewportHeight } = useWindowDimensions();
    const shortViewport = viewportHeight < breakpoints.compactHeight;
    useEffect(() => {
        if (shortViewport) {
            setCollapsed(true);
        }
    }, [shortViewport, setCollapsed]);
    const musicItem = useCurrentMusic();
    const musicState = useMusicState();
    const paused = musicIsPaused(musicState);

    /**
     * 【横屏侧栏播放卡：默认收起控制键】
     * 横屏时屏幕高度紧张，卡片默认只留「封面 + 歌名」，把纵向空间让给中间内容；
     * 点一次信息区 → 展开上一首/播放/下一首，4 秒无操作自动收起；
     * 展开状态下再点一次 → 进入歌曲播放页。
     * 竖屏走的是另一套底部播放条（musicBar），两边状态互不影响。
     */
    const [controlsOpen, setControlsOpen] = useState(false);
    const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearHideTimer = () => {
        if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
        }
    };

    const scheduleHide = () => {
        clearHideTimer();
        hideTimerRef.current = setTimeout(() => {
            setControlsOpen(false);
            hideTimerRef.current = null;
        }, 4000);
    };

    useEffect(() => clearHideTimer, []);

    const onCardPress = () => {
        if (collapsed) {
            // 窄栏没有空间放按钮，直接进播放页
            navigateTo(ROUTE_PATH.MUSIC_DETAIL);
            return;
        }
        if (!controlsOpen) {
            setControlsOpen(true);
            scheduleHide();
            return;
        }
        clearHideTimer();
        setControlsOpen(false);
        navigateTo(ROUTE_PATH.MUSIC_DETAIL);
    };

    const artwork =
        typeof musicItem?.artwork === "string" ? musicItem.artwork : undefined;

    const togglePlay = () => {
        if (paused) {
            TrackPlayer.play();
        } else {
            TrackPlayer.pause();
        }
    };

    const width = collapsed ? 64 : 200;

    const renderGroup = (group: INavGroup, index: number) => (
        <View key={group.title} style={styles.group}>
            {!collapsed && index > 0 ? (
                <Text
                    style={[styles.groupTitle, { color: palette.textTertiary }]}>
                    {t(group.title)}
                </Text>
            ) : (
                <View
                    style={[
                        styles.groupDivider,
                        { backgroundColor: palette.divider },
                    ]}
                />
            )}
            {group.items.map(item => (
                <NavItem key={item.key} item={item} collapsed={collapsed} />
            ))}
        </View>
    );

    return (
        <View
            style={[
                styles.container,
                {
                    width,
                    paddingTop: insets.top,
                    paddingBottom: insets.bottom,
                    backgroundColor: palette.surface,
                    borderRightColor: palette.divider,
                },
            ]}>
            {/* 顶部：暖阳黑猫品牌位 + 折叠按钮 */}
            <View
                style={[
                    styles.brandWrap,
                    { borderBottomColor: palette.divider },
                ]}>
                <Pressable hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={
                        collapsed ? t("sidebar.expand") : t("sidebar.collapse")
                    }
                    onPress={() => {
                        // 品牌位即折叠开关：点 logo 收起/展开，省掉原来单独占一行的折叠按钮
                        const next = !collapsed;
                        setCollapsed(next);
                        setSidebarCollapsed(next);
                    }}
                    style={({ pressed }) => [
                        styles.brand,
                        { opacity: pressed ? 0.65 : 1 },
                    ]}>
                    <FastImage
                        style={styles.brandIcon}
                        placeholderSource={ImgAsset.logoCatWarm}
                    />
                    {!collapsed ? (
                        <View style={styles.brandTextGroup}>
                            <Text
                                style={[
                                    styles.brandName,
                                    { color: palette.text },
                                ]}>
                                Free Tune
                            </Text>
                            <Text
                                style={[
                                    styles.brandSlogan,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("sidebar.tagline")}
                            </Text>
                        </View>
                    ) : null}
                </Pressable>
            </View>

            {/* 中部：分组导航 */}
            <ScrollView
                style={styles.navScroll}
                contentContainerStyle={styles.navScrollContent}
                showsVerticalScrollIndicator={false}>
                {NAV_GROUPS.map(renderGroup)}
            </ScrollView>

            {/* 底部：当前播放歌曲卡片
                折叠态**不渲染**：窄栏里那块封面+按钮会一直占着底部，
                用户要求收起后底部彻底干净（展开后再恢复完整播放卡）。
                因此这块里不再写 collapsed 分支——它只会在展开态渲染。 */}
            {collapsed ? null : (
            <View style={styles.footer}>
                <View
                    style={[
                        styles.miniPlayer,
                        {
                            backgroundColor: palette.surfaceMuted,
                            borderColor: palette.divider,
                        },
                    ]}>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={
                            controlsOpen
                                ? t("sidebar.openPlayer")
                                : t("sidebar.expandControls")
                        }
                        onPress={onCardPress}
                        style={({ pressed }) => [
                            styles.miniInfoRow,
                            { opacity: pressed ? 0.7 : 1 },
                        ]}>
                        <FastImage
                            style={styles.miniCover}
                            source={artwork}
                            placeholderSource={ImgAsset.albumDefault}
                        />
                        <View style={styles.miniInfo}>
                                <Text
                                    numberOfLines={1}
                                    style={[
                                        styles.miniTitle,
                                        { color: palette.text },
                                    ]}>
                                    {musicItem?.title ?? t("sidebar.emptyPlaying")}
                                </Text>
                                <Text
                                    numberOfLines={1}
                                    style={[
                                        styles.miniArtist,
                                        { color: palette.textTertiary },
                                    ]}>
                                    {musicItem?.artist ?? "Free Tune"}
                                </Text>
                        </View>
                    </Pressable>

                    {controlsOpen ? (
                        <View style={styles.miniControls}>
                            {controlsOpen ? (
                                <Pressable hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={t("sidebar.previous")}
                                    onPress={() => TrackPlayer.skipToPrevious()}
                                    style={({ pressed }) => [
                                        styles.miniCtrlBtn,
                                        { opacity: pressed ? 0.5 : 1 },
                                    ]}>
                                    <Icon
                                        name="skip-left"
                                        size={rpx(34)}
                                        color={palette.text}
                                    />
                                </Pressable>
                            ) : null}
                            {controlsOpen ? (
                                <Pressable hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={
                                        paused
                                            ? t("sidebar.play")
                                            : t("sidebar.pause")
                                    }
                                    onPress={() => {
                                        if (controlsOpen) scheduleHide();
                                        togglePlay();
                                    }}
                                    style={({ pressed }) => [
                                        styles.miniCtrlBtn,
                                        styles.miniPlayBtn,
                                        {
                                            backgroundColor: palette.accentSoft,
                                            opacity: pressed ? 0.6 : 1,
                                        },
                                    ]}>
                                    <Icon
                                        name={paused ? "play" : "pause"}
                                        size={rpx(32)}
                                        color={palette.accent}
                                    />
                                </Pressable>
                            ) : null}
                            {controlsOpen ? (
                                <Pressable hitSlop={8}
                                    accessibilityRole="button"
                                    accessibilityLabel={t("sidebar.next")}
                                    onPress={() => TrackPlayer.skipToNext()}
                                    style={({ pressed }) => [
                                        styles.miniCtrlBtn,
                                        { opacity: pressed ? 0.5 : 1 },
                                    ]}>
                                    <Icon
                                        name="skip-right"
                                        size={rpx(34)}
                                        color={palette.text}
                                    />
                                </Pressable>
                            ) : null}
                        </View>
                    ) : null}
                </View>
            </View>
            )}
        </View>
    );
}

// 侧栏容器只在主题 / 当前歌曲 / 折叠状态 / 安全区变化时重渲染；
// 路由切换由内部 NavItem 各自订阅，容器本身稳定不动。
export default memo(DesktopSidebar);

const styles = StyleSheet.create({
    container: {
        flexDirection: "column",
        borderRightWidth: StyleSheet.hairlineWidth,
        flexShrink: 0,
    },
    brandWrap: {
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: 84,
        paddingVertical: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
    },
    brand: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 6,
    },
    brandIcon: {
        width: 40,
        height: 40,
        // 暖阳黑猫透明底玻璃块，直接透出侧栏底色
    },
    brandTextGroup: {
        marginLeft: 9,
    },
    brandName: {
        fontSize: 17,
        fontWeight: "800",
        letterSpacing: 0.5,
    },
    brandSlogan: {
        fontSize: 10,
        marginTop: 1,
        letterSpacing: 1,
    },
    collapseBtn: {
        marginTop: 4,
        width: 40,
        height: 22,
        alignItems: "center",
        justifyContent: "center",
    },
    navScroll: {
        flex: 1,
    },
    navScrollContent: {
        paddingHorizontal: 8,
        paddingBottom: 12,
    },
    group: {
        marginTop: 10,
    },
    groupTitle: {
        fontSize: 12,
        paddingHorizontal: 12,
        marginBottom: 4,
        letterSpacing: 1,
    },
    groupDivider: {
        height: StyleSheet.hairlineWidth,
        marginHorizontal: 8,
        marginBottom: 6,
    },
    navItem: {
        height: 42,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 12,
        borderRadius: 12,
        marginBottom: 2,
    },
    navItemCollapsed: {
        justifyContent: "center",
        paddingHorizontal: 0,
    },
    navLabel: {
        fontSize: 15,
        marginLeft: 14,
        flexShrink: 1,
    },
    footer: {
        paddingHorizontal: 8,
        paddingTop: 10,
        paddingBottom: 12,
    },
    miniPlayer: {
        padding: 10,
        paddingBottom: 6,
        borderRadius: 16,
        borderWidth: StyleSheet.hairlineWidth,
    },
    miniInfoRow: {
        flexDirection: "row",
        alignItems: "center",
    },
    miniCover: {
        width: 44,
        height: 44,
        borderRadius: 8,
    },
    miniInfo: {
        flex: 1,
        marginLeft: 10,
        justifyContent: "center",
    },
    miniTitle: {
        fontSize: 13,
        fontWeight: "600",
    },
    miniArtist: {
        fontSize: 11,
        marginTop: 3,
    },
    miniControls: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        marginTop: 6,
    },
    miniCtrlBtn: {
        width: 44,
        height: 32,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
    },
    miniPlayBtn: {
        width: 44,
        borderRadius: 16,
        marginHorizontal: 8,
    },
});
