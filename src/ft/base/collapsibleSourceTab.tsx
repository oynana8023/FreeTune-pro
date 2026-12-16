
import Text from "@ft/base/appText";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { fontWeightConst } from "@ft/tokens/uiConst";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View } from "react-native";

interface IRoute {
    key: string;
    title?: string;
}

interface IProps {
    /** 音源路由列表（key=插件 hash，title=音源名） */
    routes: IRoute[];
    /** 当前选中的下标 */
    index: number;
    /** 切换到指定 key */
    jumpTo: (key: string) => void;
    /** 受控展开态：提供后，本组件不渲染内部头部（箭头由页面标题栏的 SourceExpandButton 提供） */
    expanded?: boolean;
    /** 受控展开态回调 */
    onExpandedChange?: (v: boolean) => void;
}

/**
 * 标题栏右侧的「展开音源」箭头按钮 —— 极简：只有一个箭头，无圆形底、无边框。
 * 放在 AppBar 的 actionComponent 插槽里，位置正是页面标题栏最右侧。
 */
export function SourceExpandButton({
    expanded,
    onPress,
}: {
    expanded: boolean;
    onPress: () => void;
}) {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const rotation = useRef(new Animated.Value(expanded ? 1 : 0)).current;

    useEffect(() => {
        Animated.timing(rotation, {
            toValue: expanded ? 1 : 0,
            duration: 180,
            useNativeDriver: true,
        }).start();
    }, [expanded, rotation]);

    const chevronRotate = rotation.interpolate({
        inputRange: [0, 1],
        outputRange: ["45deg", "225deg"],
    });

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? t("source.collapseA11y") : t("source.expandA11y")}
            accessibilityState={{ expanded }}
            hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
            onPress={onPress}
            style={({ pressed }) => [
                styles.expandBtn,
                { opacity: pressed ? 0.45 : 0.9 },
            ]}>
            <Animated.View
                style={[
                    styles.expandChevron,
                    {
                        borderColor: palette.accent,
                        transform: [{ rotate: chevronRotate }],
                    },
                ]}
            />
        </Pressable>
    );
}

/**
 * 可折叠音源切换器
 * =================================
 * 用于榜单 / 推荐歌单 / 搜索结果等「按音源分页」的场景。
 *
 * 两种模式：
 * 1. 受控模式（传了 expanded + onExpandedChange）：
 *    - 本组件只负责渲染「展开后的音源胶囊行」，不渲染头部；
 *    - 展开开关由页面标题栏右侧的 SourceExpandButton 控制；
 *    - 折叠时音源名完全不显示，展开后显示（含单音源）。
 * 2. 非受控模式（搜索页等）：
 *    - 本组件自己渲染一行头部「音源」胶囊 + 右侧箭头，点击展开。
 *
 * 单音源也会展开显示「{t("source.current")}」胶囊（原来直接 return null 导致点击无反应，已修复）。
 */
export default function CollapsibleSourceTab({
    routes,
    index,
    jumpTo,
    expanded: controlledExpanded,
    onExpandedChange,
}: IProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const [innerExpanded, setInnerExpanded] = useState(false);
    const rotation = useRef(new Animated.Value(0)).current;

    const controlled =
        controlledExpanded !== undefined && !!onExpandedChange;
    const expanded = controlled ? controlledExpanded! : innerExpanded;

    useEffect(() => {
        Animated.timing(rotation, {
            toValue: expanded ? 1 : 0,
            duration: 180,
            useNativeDriver: true,
        }).start();
    }, [expanded, rotation]);

    // 没有任何音源时不渲染；单音源仍需渲染，保证点击标题栏箭头有反馈
    if (!routes || routes.length === 0) return null;

    const chevronRotate = rotation.interpolate({
        inputRange: [0, 1],
        outputRange: ["45deg", "225deg"],
    });

    const toggle = () => {
        if (controlled) onExpandedChange!(!expanded);
        else setInnerExpanded(v => !v);
    };

    const handleSelect = (key: string) => {
        if (controlled) onExpandedChange!(false);
        else setInnerExpanded(false);
        jumpTo(key);
    };

    const single = routes.length === 1;

    return (
        <View style={styles.container}>
            {/* 非受控模式（搜索页）：与受控模式统一为极简箭头——去掉旧的「音源」胶囊
                与圆形底边框按钮，只保留一个右对齐、无底无边框的箭头，点击展开音源列表。 */}
            {!controlled && (
                <View style={styles.simpleHeader}>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={expanded ? t("source.collapseA11y") : t("source.expandA11y")}
                        accessibilityState={{ expanded }}
                        hitSlop={{ top: 16, bottom: 16, left: 16, right: 16 }}
                        onPress={toggle}
                        style={({ pressed }) => [
                            styles.expandBtn,
                            { opacity: pressed ? 0.45 : 0.9 },
                        ]}>
                        <Animated.View
                            accessibilityElementsHidden
                            style={[
                                styles.expandChevron,
                                {
                                    borderColor: palette.accent,
                                    transform: [{ rotate: chevronRotate }],
                                },
                            ]}
                        />
                    </Pressable>
                </View>
            )}

            {/* 展开后露出音源胶囊列表（单音源也显示，避免点击无反馈） */}
            {expanded && (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.pillsRow}>
                    {single ? (
                        <View
                            style={[
                                styles.pill,
                                {
                                    backgroundColor: palette.accentSoft,
                                    borderColor: palette.accent,
                                },
                            ]}>
                            <Text
                                numberOfLines={1}
                                style={[styles.pillText, styles.pillTextActive, { color: palette.accent }]}>
                                {routes[0]?.title ?? t("source.unknown")}
                            </Text>
                            <Text style={[styles.singleHint, { color: palette.textSecondary }]}>
                                {t("source.current")}
                            </Text>
                        </View>
                    ) : (
                        routes.map((route, i) => {
                            const active = i === index;
                            return (
                                <Pressable hitSlop={8}
                                    key={route.key}
                                    accessibilityRole="button"
                                    accessibilityLabel={route.title ?? t("source.unknown")}
                                    accessibilityState={{ selected: active }}
                                    onPress={() => handleSelect(route.key)}
                                    style={({ pressed }) => [
                                        styles.pill,
                                        {
                                            backgroundColor: active
                                                ? palette.accentSoft
                                                : palette.surfaceGlass,
                                            borderColor: active ? palette.accent : palette.divider,
                                            opacity: pressed ? 0.7 : 1,
                                        },
                                    ]}>
                                    <Text
                                        numberOfLines={1}
                                        style={[
                                            styles.pillText,
                                            active ? styles.pillTextActive : styles.pillTextInactive,
                                            {
                                                color: active
                                                    ? palette.accent
                                                    : palette.textSecondary,
                                            },
                                        ]}>
                                        {route.title ?? t("source.unknown")}
                                    </Text>
                                </Pressable>
                            );
                        })
                    )}
                </ScrollView>
            )}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    container: {
        paddingHorizontal: rpx(32),
        paddingVertical: rpx(10),
    },
    // 非受控模式头部：箭头右对齐，与受控模式标题栏箭头视觉一致
    simpleHeader: {
        flexDirection: "row",
        justifyContent: "flex-end",
        minHeight: rpx(56),
    },
    // 极简箭头：无背景、无边框，只有一个小箭头
    expandBtn: {
        width: rpx(40),
        height: rpx(56),
        alignItems: "center",
        justifyContent: "center",
    },
    expandChevron: {
        width: rpx(17),
        height: rpx(17),
        borderRightWidth: rpx(3),
        borderBottomWidth: rpx(3),
        borderRadius: rpx(2),
        marginTop: -rpx(5),
    },
    pillsRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingTop: rpx(6),
        paddingBottom: rpx(4),
    },
    pill: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: rpx(26),
        paddingVertical: rpx(12),
        borderRadius: rpx(30),
        borderWidth: StyleSheet.hairlineWidth,
        marginRight: rpx(16),
    },
    pillText: {
        fontSize: rpx(26),
        maxWidth: rpx(220),
    },
    pillTextActive: {
        fontWeight: fontWeightConst.bolder,
    },
    pillTextInactive: {
        fontWeight: fontWeightConst.medium,
    },
    singleHint: {
        fontSize: rpx(19),
        marginLeft: rpx(12),
    },
    }),
);
