import Text from "@ft/base/appText";
import ConceptBackground from "@ft/base/conceptBackground";
import ConceptIconButton from "@ft/base/conceptIconButton";
import FastImage from "@ft/base/fastImage";
import Icon, { IIconName } from "@ft/base/icon";
import IconButton from "@ft/base/iconButton";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import { showPanel } from "@ft/components/panels/usePanel";
import { formatListenDuration, usePlayStats } from "@ft/core/playStats";
import useOrientation from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from "@ft/tokens/uiTokens";
import { computePersona } from "@ft/utils/musicInsights";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { useNavigation } from "@react-navigation/native";
import React from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import MusicSheet, { useSheetsBase, useStarredSheets } from "@/compat/musicSheet";

import type { ILanguageData } from "@ft/types/core/i18n";

/**
 * 「我的」页面（概念版结构 · 2026-12 重构）
 *
 * 顺序：音乐时光机（置顶，只展示统计）→ 喜欢/最近/本地 三入口 →
 * 我的歌单 / 收藏歌单。不登录，所以没有头像与用户名；
 * 「最近」入口即历史记录，与时光机统计分工：一个看列表，一个看统计。
 */
export default function Mine() {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const navigate = useNavigate();
    const navigation = useNavigation<any>();
    const orientation = useOrientation();
    /** 横屏是仪表盘：左列统计 + 快捷入口，右列歌单，不是把竖屏单列拉宽 */
    const landscape = orientation === "horizontal";

    // 歌单区页签：我的歌单 / 收藏歌单
    const [activeTab, setActiveTab] = React.useState<"mine" | "starred">(
        "mine",
    );

    const sheets = useSheetsBase();
    const starredSheets = useStarredSheets();
    const stats = usePlayStats();
    const persona = React.useMemo(() => computePersona(stats), [stats]);

    const favoriteSheet = sheets.find(it => it.id === MusicSheet.defaultSheet.id);
    /**
     * useSheetsBase() 只含本地歌单（含默认「我喜欢」），platform 恒为「本地」，
     * 不能用 !it.platform 过滤——那样会把自建歌单全排除。
     */
    const mySheets = sheets.filter(it => it.id !== MusicSheet.defaultSheet.id);

    // 顶部三个快捷入口，点击都落到真实功能页
    const quickEntries: {
        key: string;
        icon: IIconName;
        labelKey: keyof ILanguageData;
        onPress: () => void;
    }[] = [
        {
            key: "favorite",
            icon: "heart",
            labelKey: "mine.quickFavorite",
            onPress: () => openSheet(favoriteSheet?.id),
        },
        {
            key: "recent",
            icon: "clock-outline",
            labelKey: "mine.quickRecent",
            onPress: () => navigate(ROUTE_PATH.HISTORY),
        },
        {
            key: "local",
            icon: "folder-music-outline",
            labelKey: "mine.quickLocal",
            onPress: () => navigate(ROUTE_PATH.LOCAL),
        },
    ];

    const openSheet = (id?: string) => {
        if (id) {
            navigate(ROUTE_PATH.LOCAL_SHEET_DETAIL, { id });
        }
    };

    /**
     * 歌单横列：与「点进歌单详情后」一致的样式——左侧方形圆角封面，
     * 右侧标题 + 副标题（作品数 / 来源）。无封面时回退到图标占位。
     */
    const renderSheetRow = (
        key: string,
        icon: IIconName,
        title: string,
        subtitle: string,
        cover: string | undefined,
        onPress: () => void,
    ) => (
        <Pressable hitSlop={8}
            key={key}
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={onPress}
            style={({ pressed }) => [
                styles.sheetRow,
                {
                    backgroundColor: palette.surfaceFuse,
                    borderColor: palette.divider,
                    opacity: pressed ? 0.75 : 1,
                },
            ]}>
            {cover ? (
                <FastImage source={cover} style={styles.sheetCover} />
            ) : (
                <View
                    style={[
                        styles.sheetCover,
                        styles.sheetCoverFallback,
                        { backgroundColor: palette.surfaceMuted },
                    ]}>
                    <Icon name={icon} size={rpx(40)} color={palette.accent} />
                </View>
            )}
            <View style={styles.sheetInfo}>
                <Text
                    numberOfLines={1}
                    style={[styles.sheetTitle, { color: palette.text }]}>
                    {title}
                </Text>
                <Text
                    numberOfLines={1}
                    style={[
                        styles.sheetCount,
                        { color: palette.textTertiary },
                    ]}>
                    {subtitle}
                </Text>
            </View>
            <Icon
                name="arrow-right-end-on-rectangle"
                size={rpx(28)}
                color={palette.textTertiary}
            />
        </Pressable>
    );

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <ScrollView
                style={styles.flex1}
                contentContainerStyle={[
                    styles.content,
                    landscape ? styles.contentLandscape : null,
                ]}
                showsVerticalScrollIndicator={false}>
            {/* 顶部：标题 + 圆形操作按钮 */}
            <View style={styles.header}>
                <Text style={[styles.title, { color: palette.text }]}>
                    {t("mine.title")}
                </Text>
                <View style={styles.headerActions}>
                    <ConceptIconButton
                        name="magnifying-glass"
                        accessibilityLabel={t("common.search")}
                        onPress={() => navigate(ROUTE_PATH.SEARCH_PAGE)}
                    />
                    {/* 三横线打开侧边菜单，里面可进设置页；设置只从这里进 */}
                    <ConceptIconButton
                        name="bars-3"
                        accessibilityLabel={t("mine.menu")}
                        style={styles.headerActionGap}
                        onPress={() => {
                            navigation?.openDrawer();
                        }}
                    />
                </View>
            </View>

            <View style={landscape ? styles.landscapeLeft : styles.portraitGroup}>
            {/* 音乐时光机：置顶，只展示统计，点进去是统计页而非历史列表 */}
            <Pressable hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t("mine.timelineEntry")}
                onPress={() => navigate(ROUTE_PATH.MUSIC_TIMELINE)}
                style={({ pressed }) => [
                    styles.heroCard,
                    {
                        backgroundColor: palette.surfaceFuse,
                        borderColor: palette.divider,
                        shadowColor: palette.shadow,
                        opacity: pressed ? 0.92 : 1,
                    },
                ]}>
                <View style={styles.heroTop}>
                    <View
                        style={[
                            styles.heroBadge,
                            { backgroundColor: palette.accentSoft },
                        ]}>
                        <Text
                            style={[
                                styles.heroBadgeText,
                                { color: palette.accent },
                            ]}>
                            {`${persona.emoji} ${t(persona.titleKey, persona.titleParams)}`}
                        </Text>
                    </View>
                    <Icon
                        name="clock-outline"
                        size={rpx(38)}
                        color={palette.accent}
                    />
                </View>
                <View style={styles.heroTitleRow}>
                    <Text style={[styles.heroTitle, { color: palette.text }]}>
                        {t("mine.musicWord")}
                    </Text>
                    <Text
                        style={[
                            styles.heroTitle,
                            { color: palette.accent },
                        ]}>
                        {t("mine.timelineWord")}
                    </Text>
                </View>
                <Text
                    style={[styles.heroSub, { color: palette.textSecondary }]}>
                    {t("mine.timelineHint")}
                </Text>
                <View
                    style={[
                        styles.heroDivider,
                        { backgroundColor: palette.divider },
                    ]}
                />
                <View style={styles.heroStats}>
                    <View style={styles.heroStatBlock}>
                        <Text
                            style={[
                                styles.heroStatValue,
                                { color: palette.text },
                            ]}>
                            {formatListenDuration(stats.totalListenMs)}
                        </Text>
                        <Text
                            style={[
                                styles.heroStatLabel,
                                { color: palette.textTertiary },
                            ]}>
                            {t("mine.statListen")}
                        </Text>
                    </View>
                    <View style={styles.heroStatBlock}>
                        <Text
                            style={[
                                styles.heroStatValue,
                                { color: palette.text },
                            ]}>
                            {t("mine.playTimes", { count: stats.totalPlayCount })}
                        </Text>
                        <Text
                            style={[
                                styles.heroStatLabel,
                                { color: palette.textTertiary },
                            ]}>
                            {t("mine.statPlay")}
                        </Text>
                    </View>
                    <View style={styles.heroStatBlock}>
                        <Text
                            style={[
                                styles.heroStatValue,
                                { color: palette.text },
                            ]}>
                            {t("mine.trackCount", { count: stats.uniqueTrackCount })}
                        </Text>
                        <Text
                            style={[
                                styles.heroStatLabel,
                                { color: palette.textTertiary },
                            ]}>
                            {t("mine.statTracks")}
                        </Text>
                    </View>
                </View>
                <Text
                    style={[
                        styles.heroMore,
                        { color: palette.accent },
                    ]}>
                    {t("mine.viewStats")}
                </Text>
            </Pressable>

            {/* 三个快捷入口：喜欢 / 最近 / 本地 */}
            <View style={styles.quickRow}>
                {quickEntries.map(entry => (
                    <Pressable hitSlop={8}
                        key={entry.key}
                        accessibilityRole="button"
                        accessibilityLabel={t(entry.labelKey)}
                        onPress={entry.onPress}
                        style={({ pressed }) => [
                            styles.quickItem,
                            {
                                backgroundColor: palette.surfaceFuse,
                                borderColor: palette.divider,
                                opacity: pressed ? 0.7 : 1,
                            },
                        ]}>
                        <View
                            style={[
                                styles.quickCircle,
                                { backgroundColor: palette.accentSoft },
                            ]}>
                            <Icon
                                name={entry.icon}
                                size={rpx(40)}
                                color={palette.accent}
                            />
                        </View>
                        <Text
                            style={[
                                styles.quickLabel,
                                { color: palette.text },
                            ]}>
                            {t(entry.labelKey)}
                        </Text>
                    </Pressable>
                ))}
            </View>

            </View>

            <View style={landscape ? styles.landscapeRight : styles.portraitGroup}>
            {/* 我的歌单 / 收藏歌单：切换页签，内容与空提示跟随对应页签 */}
            <View style={styles.section}>
                <View style={styles.sectionHeader}>
                    <View style={styles.sheetTabs}>
                        {(
                            [
                                { key: "mine", labelKey: "home.myPlaylists" },
                                { key: "starred", labelKey: "home.starredPlaylists" },
                            ] as const
                        ).map(tab => {
                            const active = activeTab === tab.key;
                            return (
                                <Pressable hitSlop={8}
                                    key={tab.key}
                                    accessibilityRole="button"
                                    accessibilityLabel={t(tab.labelKey)}
                                    onPress={() => setActiveTab(tab.key)}
                                    style={({ pressed }) => [
                                        styles.sheetTab,
                                        {
                                            backgroundColor: active
                                                ? palette.accentSoft
                                                : palette.surfaceFuse,
                                            borderColor: active
                                                ? palette.accent
                                                : palette.divider,
                                            opacity: pressed ? 0.7 : 1,
                                        },
                                    ]}>
                                    <Text
                                        style={[
                                            styles.sheetTabText,
                                            {
                                                color: active
                                                    ? palette.accent
                                                    : palette.text,
                                            },
                                        ]}>
                                        {t(tab.labelKey)}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </View>
                    <View style={styles.sheetActions}>
                        <IconButton
                            name="plus"
                            sizeType="normal"
                            accessibilityLabel={t("mine.newSheet")}
                            onPress={() => showPanel("CreateMusicSheet")}
                        />
                        <IconButton
                            name="inbox-arrow-down"
                            sizeType="normal"
                            accessibilityLabel={t("mine.importSheet")}
                            style={styles.actionIconGap}
                            onPress={() => showPanel("ImportMusicSheet")}
                        />
                    </View>
                </View>

                {activeTab === "mine" ? (
                    <>
                        {mySheets.length ? (
                            mySheets.map(sheet =>
                                renderSheetRow(
                                    sheet.id,
                                    "musical-note",
                                    sheet.title ?? t("mine.untitledSheet"),
                                    t("mine.trackCount", { count: sheet.worksNum ?? 0 }),
                                    sheet.coverImg ?? sheet.artwork,
                                    () => openSheet(sheet.id),
                                ),
                            )
                        ) : (
                            <Text
                                style={[
                                    styles.emptyTip,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("mine.emptyMine")}
                            </Text>
                        )}
                    </>
                ) : (
                    <>
                        {starredSheets.length ? (
                            <>
                                {starredSheets.slice(0, 5).map(sheet =>
                                    renderSheetRow(
                                        `starred-${sheet.id}`,
                                        "bookmark-square",
                                        sheet.title ?? t("mine.untitledSheet"),
                                        sheet.artist ?? t("mine.starredArtist"),
                                        sheet.coverImg ?? sheet.artwork,
                                        () =>
                                            navigate(
                                                ROUTE_PATH.PLUGIN_SHEET_DETAIL,
                                                {
                                                    sheetInfo: sheet,
                                                },
                                            ),
                                    ),
                                )}
                                <Pressable hitSlop={8}
                                    accessibilityRole="button"
                                    onPress={() =>
                                        navigate(ROUTE_PATH.STARRED_SHEETS)
                                    }
                                    style={styles.viewAll}>
                                    <Text
                                        style={[
                                            styles.viewAllText,
                                            { color: palette.accent },
                                        ]}>
                                        {t("mine.viewAllStarred")}
                                    </Text>
                                </Pressable>
                            </>
                        ) : (
                            <Text
                                style={[
                                    styles.emptyTip,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("mine.emptyStarred")}
                            </Text>
                        )}
                    </>
                )}
            </View>
            </View>
            </ScrollView>
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    flex1: {
        flex: 1,
    },
    content: {
        paddingHorizontal: rpx(32),
        paddingTop: rpx(16),
        // 底部播放条占位（150rpx），让最后一行歌单能滚出来
        paddingBottom: rpx(MUSIC_BAR_RESERVE),
        // 宽屏/桌面壳下限宽居中，避免整行元素横穿大屏
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    contentLandscape: {
        flexDirection: "row",
        alignItems: "flex-start",
        columnGap: rpx(24),
    },
    landscapeLeft: { flex: 0.92, minWidth: 0 },
    landscapeRight: { flex: 1.08, minWidth: 0 },
    portraitGroup: { width: "100%" },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: rpx(24),
    },
    title: {
        fontSize: rpx(52),
        fontWeight: "700",
        letterSpacing: rpx(1),
    },
    headerActions: {
        flexDirection: "row",
    },
    headerActionGap: {
        marginLeft: rpx(16),
    },
    heroCard: {
        borderRadius: rpx(32),
        padding: rpx(28),
        borderWidth: StyleSheet.hairlineWidth,
        shadowOpacity: 0.35,
        shadowRadius: rpx(18),
        shadowOffset: { width: 0, height: rpx(6) },
        elevation: 2,
    },
    heroTop: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    heroBadge: {
        paddingHorizontal: rpx(16),
        paddingVertical: rpx(8),
        borderRadius: rpx(16),
    },
    heroBadgeText: {
        fontSize: rpx(20),
        fontWeight: "600",
    },
    heroTitleRow: {
        flexDirection: "row",
        alignItems: "baseline",
        marginTop: rpx(18),
    },
    heroTitle: {
        fontSize: rpx(76),
        fontWeight: "800",
        letterSpacing: rpx(2),
        lineHeight: rpx(92),
    },
    heroSub: {
        fontSize: rpx(24),
        marginTop: rpx(2),
    },
    heroDivider: {
        height: StyleSheet.hairlineWidth,
        marginVertical: rpx(24),
    },
    heroStats: {
        flexDirection: "row",
    },
    heroStatBlock: {
        flex: 1,
    },
    heroStatValue: {
        fontSize: rpx(28),
        fontWeight: "700",
    },
    heroStatLabel: {
        fontSize: rpx(20),
        marginTop: rpx(8),
    },
    heroMore: {
        fontSize: rpx(22),
        marginTop: rpx(24),
    },
    section: {
        marginTop: rpx(36),
    },
    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: rpx(16),
        paddingHorizontal: rpx(2),
    },
    sectionTitle: {
        fontSize: rpx(34),
        fontWeight: "700",
    },
    sheetTabs: {
        flexDirection: "row",
        alignItems: "center",
    },
    // 「我的歌单 / 收藏歌单」统一标签样式
    sheetTab: {
        paddingHorizontal: rpx(20),
        paddingVertical: rpx(12),
        borderRadius: rpx(16),
        borderWidth: StyleSheet.hairlineWidth,
        marginRight: rpx(16),
    },
    sheetTabText: {
        fontSize: rpx(26),
        fontWeight: "600",
    },
    sheetActions: {
        flexDirection: "row",
        alignItems: "center",
    },
    // 右上角「+」与「导入」拉开间距，避免误触
    actionIconGap: {
        marginLeft: rpx(32),
    },
    quickRow: {
        flexDirection: "row",
        marginTop: rpx(28),
    },
    quickItem: {
        flex: 1,
        alignItems: "center",
        paddingVertical: rpx(22),
        marginHorizontal: rpx(6),
        borderRadius: rpx(24),
        borderWidth: StyleSheet.hairlineWidth,
    },
    quickCircle: {
        width: rpx(84),
        height: rpx(84),
        borderRadius: rpx(42),
        alignItems: "center",
        justifyContent: "center",
    },
    quickLabel: {
        fontSize: rpx(24),
        fontWeight: "600",
        marginTop: rpx(12),
    },
    emptyTip: {
        fontSize: rpx(24),
        lineHeight: rpx(36),
        marginTop: rpx(8),
    },
    sheetRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: rpx(18),
        paddingHorizontal: rpx(20),
        borderRadius: rpx(24),
        borderWidth: StyleSheet.hairlineWidth,
        marginBottom: rpx(16),
    },
    // 与歌单详情页一致的方形圆角封面
    sheetCover: {
        width: rpx(108),
        height: rpx(108),
        borderRadius: rpx(16),
        marginRight: rpx(20),
    },
    sheetCoverFallback: {
        alignItems: "center",
        justifyContent: "center",
    },
    sheetInfo: {
        flex: 1,
    },
    sheetTitle: {
        fontSize: rpx(30),
        fontWeight: "600",
    },
    sheetCount: {
        fontSize: rpx(24),
        marginTop: rpx(8),
    },
    viewAll: {
        paddingVertical: rpx(12),
        alignItems: "center",
    },
    viewAllText: {
        fontSize: rpx(24),
    },
    }),
);
