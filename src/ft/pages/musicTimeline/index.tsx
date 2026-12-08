import AppBar from "@ft/base/appBar";
import Text from "@ft/base/appText";
import ConceptBackground from "@ft/base/conceptBackground";
import Icon from "@ft/base/icon";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import { formatListenDuration, usePlayStats } from "@ft/core/playStats";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from "@ft/tokens/uiTokens";
import Clipboard from "@ft/utils/clipboard";
import {
    computeBadges,
    computeInsights,
    computePersona,
    computeStreak,
    computeWeekTrend,
    generateShareCaption,
    IBadge,
} from "@ft/utils/musicInsights";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { extractGenres, extractKeywords } from "@ft/utils/tasteProfile";
import Toast from "@ft/utils/toast";
import React, { useMemo, useRef, useState } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, View } from "react-native";

import type { IIconName } from "@ft/base/icon";

/** 人格卡片图标：同样是 emoji，这里统一映射到项目线性图标 */
const PERSONA_ICONS: Record<string, IIconName> = {
    explorer: "magnifying-glass",
    thinker: "alarm-outline",
    looper: "repeat-song",
    waker: "clock-outline",
    monk: "musical-note",
    curator: "album-outline",
    drifter: "play-circle-outline",
};

/** 徽章统一使用项目线性图标，避免彩色 emoji 与暖色极简风格冲突 */
const INSIGHT_ICONS: Record<string, IIconName> = {
    peak: "alarm-outline",
    loop: "repeat-song",
    longest: "clock-outline",
    streak: "fire",
    avg: "musical-note",
    days: "album-outline",
};

const BADGE_ICONS: Record<string, IIconName> = {
    first: "musical-note",
    hour: "clock-outline",
    tenhour: "heart",
    collector: "folder-music-outline",
    loop: "repeat-song",
    streak7: "fire",
    nightowl: "alarm-outline",
    earlybird: "clock-outline",
    taste: "strategy",
    hundred: "trophy",
};

/**
 * 音乐时光机 · 听歌统计
 *
 * 从「冰冷数字」升级为「有反馈的音乐档案」：
 * - 音乐人格卡：根据行为生成称号 + 描述，可点按换一换
 * - 成就徽章墙：解锁点亮、进度展示，点击查看详情
 * - 连续打卡 + 周趋势：激励持续使用
 * - 趣味发现：黄金时段、循环之王、陪伴最久等
 * - 关键词 / 风格：本地归纳，不上传
 * - 一句话名片：一键复制分享
 *
 * 数据全部来自本地 playStats，跨冷启动持久化。
 */
const TIME_BUCKETS = [
    { label: "timeline.bucket.late", from: 0, to: 5 },
    { label: "timeline.bucket.morning", from: 6, to: 8 },
    { label: "timeline.bucket.am", from: 9, to: 11 },
    { label: "timeline.bucket.noon", from: 12, to: 13 },
    { label: "timeline.bucket.pm", from: 14, to: 17 },
    { label: "timeline.bucket.night", from: 18, to: 23 },
];

/** 数字滚动动画组件 */
function CountUp({
    value,
    suffix,
    color,
    style,
}: {
    value: number;
    suffix?: string;
    color: string;
    style?: any;
}) {
    const anim = useRef(new Animated.Value(0)).current;
    const [display, setDisplay] = useState(0);

    React.useEffect(() => {
        const listener = anim.addListener(({ value: v }) => {
            setDisplay(Math.round(v));
        });
        Animated.timing(anim, {
            toValue: value,
            duration: 900,
            useNativeDriver: false,
        }).start();
        return () => {
            anim.removeListener(listener);
        };
    }, [value, anim]);

    return (
        <Text style={[style, { color }]}>
            {display}
            {suffix}
        </Text>
    );
}

export default function MusicTimeline() {
    const palette = useConceptPalette();
    const stats = usePlayStats();
    const { t } = useI18N();
    const [rankTab, setRankTab] = useState<0 | 1>(0);
    const [badgeDetail, setBadgeDetail] = useState<IBadge | null>(null);

    const persona = useMemo(() => computePersona(stats), [stats]);
    const badges = useMemo(() => computeBadges(stats), [stats]);
    const insights = useMemo(() => computeInsights(stats), [stats]);
    const streak = useMemo(() => computeStreak(stats.dailyStats), [stats.dailyStats]);
    const week = useMemo(() => computeWeekTrend(stats.dailyStats, 7), [stats.dailyStats]);
    const unlockedCount = badges.filter(b => b.unlocked).length;

    const maxWeek = Math.max(1, ...week.map(d => d.minutes));

    const bucketData = useMemo(
        () =>
            TIME_BUCKETS.map(bucket => ({
                label: bucket.label,
                count: stats.hourCounts
                    .slice(bucket.from, bucket.to + 1)
                    .reduce((sum, n) => sum + n, 0),
            })),
        [stats.hourCounts],
    );
    const maxBucket = Math.max(1, ...bucketData.map(item => item.count));
    // 时段表理论上非空；noUncheckedIndexedAccess 下仍要给出确定初值
    const favoriteBucket = bucketData.reduce<{ label: string; count: number }>(
        (best, item) => (item.count > best.count ? item : best),
        bucketData[0] ?? { label: TIME_BUCKETS[0]?.label ?? "timeline.bucket.late", count: 0 },
    );
    const keywords = useMemo(() => extractKeywords(stats.entries), [stats.entries]);
    const genres = useMemo(() => extractGenres(stats.entries), [stats.entries]);
    const rankList = useMemo(() => {
        const list = [...stats.entries];
        return rankTab === 0
            ? list.sort((a, b) => b.playCount - a.playCount).slice(0, 5)
            : list.sort((a, b) => b.listenMs - a.listenMs).slice(0, 5);
    }, [stats.entries, rankTab]);

    const card = {
        backgroundColor: palette.surfaceFuse,
        borderColor: palette.divider,
    } as const;
    // 徽章底：解锁用主色、未解锁透明（透明那条已在 StyleSheet）
    const unlockedIconBg = { backgroundColor: palette.accent } as const;

    const copyShare = () => {
        const text = generateShareCaption(stats, t);
        Clipboard.setString(text);
        Toast.success(
                `${t("toast.copiedToClipboard")} · ${t("timeline.shareCopied")}`,
            );
    };

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar withStatusBar>{t("timeline.title")}</AppBar>
            <ScrollView
                style={styles.flex1}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}>
                <Text style={[styles.heroTitle, { color: palette.text }]}>
                    {t("timeline.title")}
                </Text>
                <Text style={[styles.heroSub, { color: palette.textSecondary }]}>
                    {t("timeline.subtitle")}
                </Text>

                {/* 音乐人格卡 */}
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("timeline.shareA11y")}
                    onPress={copyShare}
                    style={({ pressed }) => [
                        styles.personaCard,
                        card,
                        { opacity: pressed ? 0.82 : 1 },
                    ]}>
                    <View style={styles.personaTop}>
                        <View
                            style={[
                                styles.personaAvatar,
                                { backgroundColor: palette.accentSoft },
                            ]}>
                            <Icon
                                name={PERSONA_ICONS[persona.id] ?? "user"}
                                size={rpx(46)}
                                color={palette.accentDeep}
                            />
                        </View>
                        <View style={styles.personaText}>
                            <Text
                                style={[
                                    styles.personaCaption,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("timeline.personaSection")}
                            </Text>
                            <Text
                                style={[
                                    styles.personaTitle,
                                    { color: palette.accent },
                                ]}>
                                {t(persona.titleKey, persona.titleParams)}
                            </Text>
                        </View>
                        <Icon
                            name="share"
                            size={rpx(30)}
                            color={palette.textTertiary}
                        />
                    </View>
                    <Text
                        style={[
                            styles.personaDesc,
                            { color: palette.textSecondary },
                        ]}>
                        {t(persona.descKey, {
                            ...persona.descParams,
                            song:
                                persona.descParams?.song ??
                                t("persona.unknownSong"),
                        })}
                    </Text>
                </Pressable>

                {/* 数据总览 */}
                <View style={[styles.card, card]}>
                    <View style={styles.statGrid}>
                        <View style={styles.statBlock}>
                            <Text
                                style={[styles.statValue, { color: palette.accent }]}>
                                {formatListenDuration(stats.totalListenMs)}
                            </Text>
                            <Text
                                style={[
                                    styles.statLabel,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("timeline.statListen")}
                            </Text>
                        </View>
                        <View style={styles.statBlock}>
                            <CountUp
                                value={stats.totalPlayCount}
                                color={palette.text}
                                style={styles.statValue}
                            />
                            <Text
                                style={[
                                    styles.statLabel,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("timeline.statPlayCount")}
                            </Text>
                        </View>
                        <View style={styles.statBlock}>
                            <CountUp
                                value={stats.uniqueTrackCount}
                                color={palette.text}
                                style={styles.statValue}
                            />
                            <Text
                                style={[
                                    styles.statLabel,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("timeline.statTracks")}
                            </Text>
                        </View>
                    </View>
                    {/* 连续打卡条 */}
                    <View
                        style={[
                            styles.streakStrip,
                            { borderTopColor: palette.divider },
                        ]}>
                        <Icon name="fire" size={rpx(30)} color={palette.warn} />
                        <Text
                            style={[
                                styles.streakText,
                                { color: palette.textSecondary },
                            ]}>
                            {t("timeline.streakSection")}
                        </Text>
                        <Text style={[styles.streakValue, { color: palette.warn }]}>
                            {t("timeline.dayUnit", { count: streak })}
                        </Text>
                    </View>
                </View>

                {/* 成就徽章墙 */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: palette.text }]}>
                            {t("timeline.badges")}
                        </Text>
                        <Text style={[styles.sectionHint, { color: palette.accent }]}>
                            {t("timeline.badgesUnlocked", { done: unlockedCount, total: badges.length })}
                        </Text>
                    </View>
                    <View style={[styles.card, card]}>
                        <View style={styles.badgeGrid}>
                            {badges.map(badge => (
                                <Pressable
                                    key={badge.id}
                                    accessibilityRole="button"
                                    accessibilityLabel={t("timeline.badgeTileA11y", {
                                        name: t(badge.nameKey, badge.nameParams),
                                        state: badge.unlocked
                                            ? t("timeline.badgeStateOn")
                                            : t("timeline.badgeStateOff"),
                                    })}
                                    onPress={() => setBadgeDetail(badge)}
                                    style={({ pressed }) => [
                                        styles.badgeItem,
                                        {
                                            backgroundColor: badge.unlocked
                                                ? palette.accentSoft
                                                : palette.surfaceMuted,
                                            borderColor: badge.unlocked
                                                ? palette.divider
                                                : "transparent",
                                            opacity: pressed ? 0.72 : 1,
                                        },
                                    ]}>
                                    <View
                                        style={[
                                            styles.badgeIconWrap,
                                            badge.unlocked
                                                ? unlockedIconBg
                                                : styles.badgeLockedBg,
                                        ]}>
                                        <Icon
                                            name={
                                                BADGE_ICONS[badge.id] ?? "trophy"
                                            }
                                            size={rpx(30)}
                                            color={
                                                badge.unlocked
                                                    ? palette.onAccent
                                                    : palette.textTertiary
                                            }
                                        />
                                    </View>
                                    <Text
                                        numberOfLines={1}
                                        style={[
                                            styles.badgeName,
                                            {
                                                color: badge.unlocked
                                                    ? palette.text
                                                    : palette.textTertiary,
                                            },
                                        ]}>
                                        {t(badge.nameKey, badge.nameParams)}
                                    </Text>
                                    {badge.unlocked ? (
                                        <Icon
                                            name="check-circle"
                                            size={rpx(24)}
                                            color={palette.accent}
                                        />
                                    ) : null}
                                    {!badge.unlocked && badge.progress > 0 ? (
                                        <View
                                            style={[
                                                styles.badgeProgress,
                                                {
                                                    width: `${badge.progress * 100}%`,
                                                    backgroundColor: palette.accent,
                                                },
                                            ]}
                                        />
                                    ) : null}
                                </Pressable>
                            ))}
                        </View>
                        {badgeDetail ? (
                            <Pressable
                                onPress={() => setBadgeDetail(null)}
                                style={styles.badgeDetailWrap}>
                                <Text
                                    style={[
                                        styles.badgeDetailTitle,
                                        { color: palette.accent },
                                    ]}>
                                    {badgeDetail.unlocked ? t("timeline.badgeUnlocked") : t("timeline.badgeLocked")} ·{" "}
                                    {t(badgeDetail.nameKey, badgeDetail.nameParams)}
                                </Text>
                                <Text
                                    style={[
                                        styles.badgeDetailDesc,
                                        { color: palette.textSecondary },
                                    ]}>
                                    {t("timeline.badgeDialogHint", {
                                        desc: t(
                                            badgeDetail.descKey,
                                            badgeDetail.descParams,
                                        ),
                                    })}
                                </Text>
                            </Pressable>
                        ) : null}
                    </View>
                </View>

                {/* 最近 7 天趋势 */}
                {stats.totalPlayCount > 0 ? (
                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <Text
                                style={[styles.sectionTitle, { color: palette.text }]}>
                                {t("timeline.trend")}
                            </Text>
                            <Text
                                style={[
                                    styles.sectionHint,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("timeline.trendUnit")}
                            </Text>
                        </View>
                        <View style={[styles.card, card]}>
                            <View style={styles.weekRow}>
                                {week.map(day => (
                                    <View key={day.date} style={styles.weekItem}>
                                        <Text
                                            style={[
                                                styles.weekValue,
                                                { color: palette.textTertiary },
                                            ]}>
                                            {day.minutes || ""}
                                        </Text>
                                        <View
                                            style={[
                                                styles.weekBarTrack,
                                                { backgroundColor: palette.surfaceMuted },
                                            ]}>
                                            <View
                                                style={[
                                                    styles.weekBar,
                                                    {
                                                        height: rpx(
                                                            Math.max(
                                                                6,
                                                                Math.round(
                                                                    (day.minutes / maxWeek) *
                                                                        110,
                                                                ),
                                                            ),
                                                        ),
                                                        backgroundColor: palette.accent,
                                                    },
                                                ]}
                                            />
                                        </View>
                                        <Text
                                            style={[
                                                styles.weekLabel,
                                                { color: palette.textSecondary },
                                            ]}>
                                            {t(day.labelKey)}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        </View>
                    </View>
                ) : null}

                {/* 趣味发现 */}
                {insights.length ? (
                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <Text
                                style={[styles.sectionTitle, { color: palette.text }]}>
                                {t("timeline.insights")}
                            </Text>
                        </View>
                        <View style={[styles.card, card]}>
                            {insights.map((insight, index) => (
                                <View
                                    key={insight.id}
                                    style={[
                                        styles.insightRow,
                                        index > 0
                                            ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.divider }
                                            : null,
                                    ]}>
                                    <Icon
                                        name={INSIGHT_ICONS[insight.id] ?? "musical-note"}
                                        size={rpx(34)}
                                        color={palette.accent}
                                    />
                                    <View style={styles.insightBody}>
                                        <Text
                                            style={[
                                                styles.insightTitle,
                                                { color: palette.textSecondary },
                                            ]}>
                                            {t(insight.titleKey)}
                                        </Text>
                                        <Text
                                            numberOfLines={1}
                                            style={[
                                                styles.insightValue,
                                                { color: palette.text },
                                            ]}>
                                            {insight.valueKey
                                                ? t(
                                                      insight.valueKey,
                                                      insight.valueParams,
                                                  )
                                                : insight.valueText}
                                        </Text>
                                        <Text
                                            style={[
                                                styles.insightDesc,
                                                { color: palette.textTertiary },
                                            ]}>
                                            {t(insight.descKey, insight.descParams)}
                                        </Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    </View>
                ) : null}

                {/* 时段分布 */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: palette.text }]}>
                            {t("timeline.timeDistribution")}
                        </Text>
                        <Text style={[styles.sectionHint, { color: palette.accent }]}>
                            {favoriteBucket.count
                                ? t("timeline.favoriteBucket", {
                                      label: t(favoriteBucket.label as any),
                                  })
                                : t("timeline.collectLater")}
                        </Text>
                    </View>
                    <View style={[styles.card, card]}>
                        <View style={styles.bucketRow}>
                            {bucketData.map(item => (
                                <View key={item.label} style={styles.bucketItem}>
                                    <Text
                                        style={[
                                            styles.bucketCount,
                                            { color: palette.textTertiary },
                                        ]}>
                                        {item.count || ""}
                                    </Text>
                                    <View
                                        style={[
                                            styles.bucketBarTrack,
                                            { backgroundColor: palette.surfaceMuted },
                                        ]}>
                                        <View
                                            style={[
                                                styles.bucketBar,
                                                {
                                                    height: rpx(
                                                        Math.max(
                                                            8,
                                                            Math.round(
                                                                (item.count / maxBucket) * 150,
                                                            ),
                                                        ),
                                                    ),
                                                    backgroundColor:
                                                        item.label === favoriteBucket.label &&
                                                        item.count
                                                            ? palette.accent
                                                            : palette.accentSoft,
                                                },
                                            ]}
                                        />
                                    </View>
                                    <Text
                                        style={[
                                            styles.bucketLabel,
                                            { color: palette.textSecondary },
                                        ]}>
                                        {t(item.label as any)}
                                    </Text>
                                </View>
                            ))}
                        </View>
                    </View>
                </View>

                {/* 单曲排行 */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: palette.text }]}>
                            {t("timeline.songRanking")}
                        </Text>
                        <View style={styles.tabRow}>
                            <Pressable
                                accessibilityRole="button"
                                onPress={() => setRankTab(0)}
                                style={({ pressed }) => [
                                    styles.tabPressable,
                                    { opacity: pressed ? 0.6 : 1 },
                                ]}>
                                <Text
                                    style={[
                                        styles.tab,
                                        {
                                            color:
                                                rankTab === 0
                                                    ? palette.accent
                                                    : palette.textTertiary,
                                        },
                                    ]}>
                                    {t("timeline.byCount")}
                                </Text>
                            </Pressable>
                            <Pressable
                                accessibilityRole="button"
                                onPress={() => setRankTab(1)}
                                style={({ pressed }) => [
                                    styles.tabPressable,
                                    { opacity: pressed ? 0.6 : 1 },
                                ]}>
                                <Text
                                    style={[
                                        styles.tab,
                                        {
                                            color:
                                                rankTab === 1
                                                    ? palette.accent
                                                    : palette.textTertiary,
                                        },
                                    ]}>
                                    {t("timeline.byDuration")}
                                </Text>
                            </Pressable>
                        </View>
                    </View>
                    <View style={[styles.card, card]}>
                        {rankList.length ? (
                            rankList.map((entry, index) => (
                                <View key={entry.key} style={styles.rankRow}>
                                    <Text
                                        style={[
                                            styles.rankIndex,
                                            {
                                                color:
                                                    index < 3
                                                        ? palette.accent
                                                        : palette.textTertiary,
                                            },
                                        ]}>
                                        {index + 1}
                                    </Text>
                                    <View style={styles.rankInfo}>
                                        <Text
                                            numberOfLines={1}
                                            style={[
                                                styles.rankTitle,
                                                { color: palette.text },
                                            ]}>
                                            {entry.title}
                                        </Text>
                                        <Text
                                            numberOfLines={1}
                                            style={[
                                                styles.rankArtist,
                                                { color: palette.textSecondary },
                                            ]}>
                                            {entry.artist ?? t("timeline.unknownArtist")}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.rankValue,
                                            { color: palette.textTertiary },
                                        ]}>
                                        {rankTab === 0
                                            ? t("timeline.playCount", { count: entry.playCount })
                                            : formatListenDuration(entry.listenMs)}
                                    </Text>
                                </View>
                            ))
                        ) : (
                            <Text
                                style={[
                                    styles.emptyTip,
                                    { color: palette.textTertiary },
                                ]}>
                                {t("timeline.emptyRank")}
                            </Text>
                        )}
                    </View>
                </View>

                {/* 关键词与风格 */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: palette.text }]}>
                            {t("timeline.taste")}
                        </Text>
                    </View>
                    <View style={[styles.card, card]}>
                        <Text style={[styles.tagCaption, { color: palette.textSecondary }]}>
                            {t("timeline.keywords")}
                        </Text>
                        <View style={styles.tagWrap}>
                            {keywords.length ? (
                                keywords.map(word => (
                                    <View
                                        key={word}
                                        style={[
                                            styles.tag,
                                            { backgroundColor: palette.accentSoft },
                                        ]}>
                                        <Text
                                            style={[
                                                styles.tagText,
                                                { color: palette.accent },
                                            ]}>
                                            {word}
                                        </Text>
                                    </View>
                                ))
                            ) : (
                                <Text
                                    style={[
                                        styles.emptyTip,
                                        { color: palette.textTertiary },
                                    ]}>
                                    {t("timeline.keywordsHint")}
                                </Text>
                            )}
                        </View>
                        <Text
                            style={[
                                styles.tagCaption,
                                styles.tagCaptionGap,
                                { color: palette.textSecondary },
                            ]}>
                            {t("timeline.genres")}
                        </Text>
                        <View style={styles.tagWrap}>
                            {genres.length ? (
                                genres.map(genre => (
                                    <View
                                        key={genre.id}
                                        style={[
                                            styles.tag,
                                            {
                                                backgroundColor: palette.accentSoft,
                                                borderWidth: StyleSheet.hairlineWidth,
                                                borderColor: palette.divider,
                                            },
                                        ]}>
                                        <Text
                                            style={[
                                                styles.tagText,
                                                { color: palette.accent },
                                            ]}>
                                            {t(genre.nameKey)}
                                        </Text>
                                    </View>
                                ))
                            ) : (
                                <Text
                                    style={[
                                        styles.emptyTip,
                                        { color: palette.textTertiary },
                                    ]}>
                                    {t("timeline.genresHint")}
                                </Text>
                            )}
                        </View>
                        <Text
                            style={[
                                styles.disclaimer,
                                { color: palette.textTertiary },
                            ]}>
                            {t("timeline.privacy")}
                        </Text>
                    </View>
                </View>
            </ScrollView>
            <MusicBar />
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
        // 底部播放条占位（150rpx）覆盖原来的 64rpx 呼吸感
        paddingBottom: rpx(MUSIC_BAR_RESERVE),
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    heroTitle: {
        fontSize: rpx(64),
        fontWeight: "800",
        letterSpacing: rpx(2),
    },
    heroSub: {
        fontSize: rpx(24),
        marginTop: rpx(8),
        marginBottom: rpx(28),
    },
    personaCard: {
        borderRadius: rpx(28),
        borderWidth: StyleSheet.hairlineWidth,
        padding: rpx(26),
        marginBottom: rpx(16),
    },
    personaTop: {
        flexDirection: "row",
        alignItems: "center",
    },
    personaAvatar: {
        width: rpx(88),
        height: rpx(88),
        borderRadius: rpx(44),
        alignItems: "center",
        justifyContent: "center",
    },
    personaEmoji: {
        fontSize: rpx(52),
    },
    personaText: {
        flex: 1,
        marginLeft: rpx(20),
    },
    personaCaption: {
        fontSize: rpx(20),
    },
    personaTitle: {
        fontSize: rpx(40),
        fontWeight: "800",
        marginTop: rpx(4),
    },
    personaDesc: {
        fontSize: rpx(24),
        lineHeight: rpx(38),
        marginTop: rpx(20),
    },
    card: {
        borderRadius: rpx(28),
        borderWidth: StyleSheet.hairlineWidth,
        padding: rpx(24),
    },
    statGrid: {
        flexDirection: "row",
    },
    statBlock: {
        flex: 1,
    },
    statValue: {
        fontSize: rpx(34),
        fontWeight: "700",
    },
    statLabel: {
        fontSize: rpx(22),
        marginTop: rpx(8),
    },
    streakStrip: {
        flexDirection: "row",
        alignItems: "center",
        borderTopWidth: StyleSheet.hairlineWidth,
        marginTop: rpx(24),
        paddingTop: rpx(18),
    },
    streakText: {
        fontSize: rpx(24),
        marginLeft: rpx(10),
        flex: 1,
    },
    streakValue: {
        fontSize: rpx(28),
        fontWeight: "700",
    },
    section: {
        marginTop: rpx(32),
    },
    sectionHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: rpx(16),
    },
    sectionTitle: {
        fontSize: rpx(32),
        fontWeight: "700",
    },
    sectionHint: {
        fontSize: rpx(22),
    },
    badgeGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "space-between",
    },
    badgeItem: {
        width: "48.5%",
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: rpx(14),
        paddingVertical: rpx(12),
        borderRadius: rpx(16),
        borderWidth: StyleSheet.hairlineWidth,
        marginBottom: rpx(12),
        overflow: "hidden",
    },
    badgeLockedBg: {
        backgroundColor: "transparent",
    },
    badgeIconWrap: {
        width: rpx(40),
        height: rpx(40),
        borderRadius: rpx(12),
        alignItems: "center",
        justifyContent: "center",
    },
    badgeProgress: {
        position: "absolute",
        bottom: 0,
        left: 0,
        height: rpx(4),
        opacity: 0.75,
    },
    badgeName: {
        flex: 1,
        fontSize: rpx(22),
        marginLeft: rpx(10),
        marginRight: rpx(6),
    },
    badgeDetailWrap: {
        marginTop: rpx(8),
        paddingTop: rpx(18),
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: "transparent",
    },
    badgeDetailTitle: {
        fontSize: rpx(24),
        fontWeight: "700",
    },
    badgeDetailDesc: {
        fontSize: rpx(22),
        marginTop: rpx(6),
        lineHeight: rpx(32),
    },
    weekRow: {
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
    },
    weekItem: {
        flex: 1,
        alignItems: "center",
    },
    weekValue: {
        fontSize: rpx(18),
        height: rpx(26),
    },
    weekBarTrack: {
        width: rpx(30),
        borderRadius: rpx(16),
        alignItems: "center",
        justifyContent: "flex-end",
        overflow: "hidden",
    },
    weekBar: {
        width: rpx(30),
        borderRadius: rpx(16),
    },
    weekLabel: {
        fontSize: rpx(20),
        marginTop: rpx(10),
    },
    insightRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        paddingVertical: rpx(16),
    },
    insightEmoji: {
        fontSize: rpx(44),
        width: rpx(64),
        textAlign: "center",
    },
    insightBody: {
        flex: 1,
        marginLeft: rpx(8),
    },
    insightTitle: {
        fontSize: rpx(20),
    },
    insightValue: {
        fontSize: rpx(28),
        fontWeight: "700",
        marginTop: rpx(2),
    },
    insightDesc: {
        fontSize: rpx(20),
        marginTop: rpx(4),
    },
    bucketRow: {
        flexDirection: "row",
        alignItems: "flex-end",
        justifyContent: "space-between",
    },
    bucketItem: {
        flex: 1,
        alignItems: "center",
    },
    bucketCount: {
        fontSize: rpx(18),
        height: rpx(26),
    },
    bucketBarTrack: {
        width: rpx(34),
        borderRadius: rpx(16),
        alignItems: "center",
        justifyContent: "flex-end",
        overflow: "hidden",
    },
    bucketBar: {
        width: rpx(34),
        borderRadius: rpx(16),
    },
    bucketLabel: {
        fontSize: rpx(20),
        marginTop: rpx(10),
    },
    tabRow: {
        flexDirection: "row",
    },
    tabPressable: {
        marginLeft: rpx(20),
        paddingVertical: rpx(6),
    },
    tab: {
        fontSize: rpx(24),
    },
    rankRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: rpx(18),
    },
    rankIndex: {
        width: rpx(40),
        fontSize: rpx(28),
        fontWeight: "700",
    },
    rankInfo: {
        flex: 1,
    },
    rankTitle: {
        fontSize: rpx(26),
    },
    rankArtist: {
        fontSize: rpx(20),
        marginTop: rpx(4),
    },
    rankValue: {
        fontSize: rpx(22),
        marginLeft: rpx(12),
    },
    tagCaption: {
        fontSize: rpx(22),
        fontWeight: "600",
    },
    tagCaptionGap: {
        marginTop: rpx(24),
    },
    tagWrap: {
        flexDirection: "row",
        flexWrap: "wrap",
        marginTop: rpx(14),
    },
    tag: {
        paddingHorizontal: rpx(18),
        paddingVertical: rpx(10),
        borderRadius: rpx(20),
        marginRight: rpx(12),
        marginBottom: rpx(12),
    },
    tagText: {
        fontSize: rpx(22),
    },
    disclaimer: {
        fontSize: rpx(18),
        marginTop: rpx(12),
        lineHeight: rpx(28),
    },
    emptyTip: {
        fontSize: rpx(22),
        lineHeight: rpx(34),
    },
    }),
);
