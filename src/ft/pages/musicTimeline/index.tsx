import AppBar from "@ft/base/appBar";
import Text from "@ft/base/appText";
import ConceptBackground from "@ft/base/conceptBackground";
import Icon from "@ft/base/icon";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import musicHistory, { getHistoryPlayedAt } from "@ft/core/musicHistory";
import { formatListenDuration, localDateKey, usePlayStats } from "@ft/core/playStats";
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
import {
    computeCareLine,
    computeMemories,
    computeTodayMoment,
    memoryTrack,
    MOOD_PRESETS,
    pickMoodTracks,
} from "@ft/utils/musicMemory";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { extractGenres, extractKeywords } from "@ft/utils/tasteProfile";
import Toast from "@ft/utils/toast";
import React, { useMemo, useRef, useState } from "react";
import {
    Animated,
    Pressable,
    ScrollView,
    StyleProp,
    StyleSheet,
    TextStyle,
    View,
} from "react-native";

import MusicSheet from "@/compat/musicSheet";
import TrackPlayer from "@/compat/trackPlayer";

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

/** 记忆卡尺寸：竖向卡片，一屏能露出下一张的边，提示可以横滑 */
const MEMORY_CARD_W = 200;
const MEMORY_GAP = 14;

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
    style?: StyleProp<TextStyle>;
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
    /** 心情点播预览：先给你看 3 首，不满意可以换一批，或只点这一首 */
    const [moodPreview, setMoodPreview] = useState<{
        id: (typeof MOOD_PRESETS)[number]["id"];
        list: IMusic.IMusicItem[];
    } | null>(null);
    /** 数据总览的时间范围：本周 / 本月 / 全部 */
    const [range, setRange] = useState<"all" | "week" | "month">("all");

    const persona = useMemo(() => computePersona(stats), [stats]);
    const badges = useMemo(() => computeBadges(stats), [stats]);
    const insights = useMemo(() => computeInsights(stats), [stats]);
    const streak = useMemo(() => computeStreak(stats.dailyStats), [stats.dailyStats]);
    const week = useMemo(() => computeWeekTrend(stats.dailyStats, 7), [stats.dailyStats]);
    const unlockedCount = badges.filter(b => b.unlocked).length;

    // 范围统计：只重算被选中的那一段，全部时直接复用 stats，避免无谓遍历
    const rangeStats = useMemo(() => {
        if (range === "all") {
            return {
                listenMs: stats.totalListenMs,
                playCount: stats.totalPlayCount,
                trackCount: stats.uniqueTrackCount,
            };
        }
        const days = range === "week" ? 7 : 30;
        const cutoff = Date.now() - days * 86400000;
        let listenMs = 0;
        let playCount = 0;
        Object.keys(stats.dailyStats).forEach(dateKey => {
            // dateKey 是本地日期字符串，直接比较日期边界，避免时区偏移把今天算漏
            const dayStart = new Date(`${dateKey}T00:00:00`).getTime();
            if (dayStart >= new Date(cutoff).setHours(0, 0, 0, 0)) {
                listenMs += stats.dailyStats[dateKey]?.listenMs ?? 0;
                playCount += stats.dailyStats[dateKey]?.playCount ?? 0;
            }
        });
        const trackCount = stats.entries.filter(e => e.lastPlayedAt >= cutoff).length;
        return { listenMs, playCount, trackCount };
    }, [range, stats]);

    // 今天 / 回忆 / 关怀 / 下一枚徽章：都基于本地统计，不联网
    const todayMoment = useMemo(() => computeTodayMoment(stats), [stats]);
    const memories = useMemo(() => computeMemories(stats, 12), [stats]);
    const care = useMemo(
        () => computeCareLine(stats, streak, todayMoment),
        [stats, streak, todayMoment],
    );
    /** 未解锁里进度最靠前的，就是「下一枚」 */
    const nextBadge = useMemo(
        () =>
            [...badges]
                .filter(b => !b.unlocked)
                .sort((a, b) => b.progress - a.progress)[0],
        [badges],
    );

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

    /** 记忆卡：直接播那天听得最多的那首 */
    const playMemory = (memory: (typeof memories)[number]) => {
        const track = memoryTrack(memory);
        if (!track) {
            Toast.warn(t("timeline.emptyRank"));
            return;
        }
        void TrackPlayer.play(track);
        Toast.success(
            t("memory.memoryPlayed", { song: track.title ?? memory.topTitle ?? "" }),
        );
    };

    /** 把某天的回忆变成真歌单：只放那天确实播过的歌，凑不出就如实提示 */
    const createMemorySheet = async (memory: (typeof memories)[number]) => {
        const tracks = musicHistory.history.filter(
            item => getHistoryPlayedAt(item) && localDateKey(getHistoryPlayedAt(item)) === memory.dateKey,
        );
        const fallback = memoryTrack(memory);
        const list = tracks.length ? tracks : fallback ? [fallback] : [];
        if (!list.length) {
            Toast.warn(t("memory.sheetEmpty"));
            return;
        }
        try {
            const title = t("memory.sheetTitle", { date: memory.dateKey.slice(5) });
            const sheetId = await MusicSheet.addSheet(title);
            await MusicSheet.addMusic(sheetId, list);
            Toast.success(t("memory.sheetCreated", { count: list.length }));
        } catch {
            Toast.warn(t("memory.sheetFail"));
        }
    };

    /** 心情点播：先从真实听过的歌里挑一组预览，不直接开播 */
    const previewMood = (mood: (typeof MOOD_PRESETS)[number]["id"]) => {
        const list = pickMoodTracks(stats, mood);
        if (!list.length) {
            Toast.warn(t("memory.moodEmpty"));
            return;
        }
        setMoodPreview({ id: mood, list });
    };

    const startMood = (list: IMusic.IMusicItem[], single = false) => {
        if (!list.length) {
            Toast.warn(t("memory.moodEmpty"));
            return;
        }
        if (single) {
            void TrackPlayer.play(list[0]!);
        } else {
            void TrackPlayer.playWithReplacePlayList(list[0]!, list);
        }
        setMoodPreview(null);
        Toast.success(single ? t("memory.moodStartOne") : t("memory.moodStart"));
    };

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

                {/* 今天：先说一句人话，再给数字 */}
                <View
                    style={[
                        styles.todayCard,
                        {
                            backgroundColor: palette.accentSoft,
                            borderColor: palette.divider,
                        },
                    ]}>
                    <View style={styles.todayTop}>
                        <Text style={[styles.todayCaption, { color: palette.accentDeep }]}>
                            {t("memory.todayLabel")}
                        </Text>
                        <View style={styles.todayDaysChip}>
                            <Text style={[styles.todayDaysText, { color: palette.accentDeep }]}>
                                {t("memory.todayTogether")} · {todayMoment.daysTogether}
                            </Text>
                        </View>
                    </View>
                    <Text style={[styles.todayTitle, { color: palette.text }]}>
                        {todayMoment.startedToday
                            ? t("memory.todayTitle", { minutes: todayMoment.minutes })
                            : t("memory.todayEmpty")}
                    </Text>
                    {todayMoment.startedToday ? (
                        <Text style={[styles.todayDetail, { color: palette.textSecondary }]}>
                            {t("memory.todayDetail", {
                                count: todayMoment.playCount,
                                days: todayMoment.daysTogether,
                            })}
                        </Text>
                    ) : null}
                    <View style={styles.careRow}>
                        <Icon name="heart" size={rpx(28)} color={palette.accent} />
                        <Text style={[styles.careText, { color: palette.textSecondary }]}>
                            {t(care.key, care.params)}
                        </Text>
                    </View>
                </View>

                {/* 翻一张回忆：横向卡片，点「再听一次」直接播那天的歌 */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: palette.text }]}>
                            {t("memory.memories")}
                        </Text>
                        <Text style={[styles.sectionHint, { color: palette.textTertiary }]}>
                            {t("memory.memoriesHint")}
                        </Text>
                    </View>
                    {memories.length ? (
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            snapToInterval={rpx(MEMORY_CARD_W + MEMORY_GAP)}
                            snapToAlignment="start"
                            decelerationRate="fast"
                            contentContainerStyle={styles.memoryRow}>
                            {memories.map(memory => (
                                <View
                                    key={memory.dateKey}
                                    style={[
                                        styles.memoryCard,
                                        { backgroundColor: palette.surfaceFuse, borderColor: palette.divider },
                                    ]}>
                                    <View style={styles.memoryTopRow}>
                                        <Text style={[styles.memoryDays, { color: palette.accent }]}>
                                            {t("memory.memoryDaysAgo", { days: memory.daysAgo })}
                                        </Text>
                                        <Text style={[styles.memoryDate, { color: palette.textTertiary }]}>
                                            {memory.dateKey.slice(5)}
                                        </Text>
                                    </View>
                                    <Text style={[styles.memoryMinutes, { color: palette.text }]}>
                                        {t("memory.memoryMinutes", { minutes: memory.minutes })}
                                    </Text>
                                    {memory.topTitle ? (
                                        <Text
                                            numberOfLines={2}
                                            style={[styles.memoryTop, { color: palette.textSecondary }]}>
                                            {t("memory.memoryTop", { song: memory.topTitle })}
                                        </Text>
                                    ) : null}
                                    {memory.topTitle ? (
                                        <Pressable hitSlop={8}
                                            accessibilityRole="button"
                                            accessibilityLabel={t("memory.memoryReplay")}
                                            onPress={() => playMemory(memory)}
                                            style={({ pressed }) => [
                                                styles.replayBtn,
                                                {
                                                    borderColor: palette.accent,
                                                    opacity: pressed ? 0.7 : 1,
                                                },
                                            ]}>
                                            <Icon
                                                name="play-circle-outline"
                                                size={rpx(26)}
                                                color={palette.accent}
                                            />
                                            <Text style={[styles.replayText, { color: palette.accent }]}>
                                                {t("memory.memoryReplay")}
                                            </Text>
                                        </Pressable>
                                    ) : null}
                                    {memory.topTitle ? (
                                        <Pressable hitSlop={8}
                                            accessibilityRole="button"
                                            accessibilityLabel={t("memory.makeSheet")}
                                            onPress={() => createMemorySheet(memory)}
                                            style={({ pressed }) => [styles.sheetBtn, { opacity: pressed ? 0.6 : 1 }]}>
                                            <Icon name="plus" size={rpx(22)} color={palette.textTertiary} />
                                            <Text style={[styles.sheetBtnText, { color: palette.textTertiary }]}>
                                                {t("memory.makeSheet")}
                                            </Text>
                                        </Pressable>
                                    ) : null}
                                </View>
                            ))}
                        </ScrollView>
                    ) : (
                        <View style={[styles.card, card]}>
                            <Text style={[styles.emptyTip, { color: palette.textTertiary }]}>
                                {t("memory.memoryEmpty")}
                            </Text>
                        </View>
                    )}
                </View>

                {/* 挑一种心情：三个真实维度的组队入口 */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: palette.text }]}>
                            {t("memory.moods")}
                        </Text>
                        <Text style={[styles.sectionHint, { color: palette.textTertiary }]}>
                            {t("memory.moodsHint")}
                        </Text>
                    </View>
                    <View style={styles.moodColumn}>
                        {MOOD_PRESETS.map(preset => (
                            <Pressable hitSlop={8}
                                key={preset.id}
                                accessibilityRole="button"
                                accessibilityLabel={t(preset.labelKey)}
                                onPress={() => previewMood(preset.id)}
                                style={({ pressed }) => [
                                    styles.moodChip,
                                    {
                                        backgroundColor: palette.surfaceFuse,
                                        borderColor: palette.divider,
                                        opacity: pressed ? 0.75 : 1,
                                    },
                                ]}>
                                <View style={styles.moodChipBody}>
                                    <Text style={[styles.moodChipLabel, { color: palette.text }]}>
                                        {t(preset.labelKey)}
                                    </Text>
                                    <Text
                                        numberOfLines={1}
                                        style={[styles.moodChipDesc, { color: palette.textTertiary }]}>
                                        {t(preset.descKey)}
                                    </Text>
                                </View>
                                <Icon
                                    name="play-circle-outline"
                                    size={rpx(34)}
                                    color={palette.accent}
                                />
                            </Pressable>
                        ))}
                    </View>
                    {moodPreview ? (
                        <View
                            style={[
                                styles.moodPreview,
                                { backgroundColor: palette.surfaceFuse, borderColor: palette.divider },
                            ]}>
                            {moodPreview.list.slice(0, 3).map((track, i) => (
                                <Text
                                    key={`${track.platform}-${track.id}-${i}`}
                                    numberOfLines={1}
                                    style={[styles.moodPreviewTrack, { color: palette.textSecondary }]}>
                                    {i + 1}. {track.title} · {track.artist}
                                </Text>
                            ))}
                            <View style={styles.moodPreviewActions}>
                                <Pressable hitSlop={8}
                                    accessibilityRole="button"
                                    onPress={() => previewMood(moodPreview.id)}
                                    style={({ pressed }) => [
                                        styles.moodPreviewBtn,
                                        { borderColor: palette.divider, opacity: pressed ? 0.7 : 1 },
                                    ]}>
                                    <Text style={[styles.moodPreviewBtnText, { color: palette.textSecondary }]}>
                                        {t("memory.moodRefresh")}
                                    </Text>
                                </Pressable>
                                <Pressable hitSlop={8}
                                    accessibilityRole="button"
                                    onPress={() => startMood(moodPreview.list, true)}
                                    style={({ pressed }) => [
                                        styles.moodPreviewBtn,
                                        { borderColor: palette.divider, opacity: pressed ? 0.7 : 1 },
                                    ]}>
                                    <Text style={[styles.moodPreviewBtnText, { color: palette.textSecondary }]}>
                                        {t("memory.moodOnlyOne")}
                                    </Text>
                                </Pressable>
                                <Pressable hitSlop={8}
                                    accessibilityRole="button"
                                    onPress={() => startMood(moodPreview.list)}
                                    style={({ pressed }) => [
                                        styles.moodPreviewBtn,
                                        {
                                            borderColor: palette.accent,
                                            backgroundColor: palette.accent,
                                            opacity: pressed ? 0.8 : 1,
                                        },
                                    ]}>
                                    <Text style={[styles.moodPreviewBtnText, { color: palette.onAccent }]}>
                                        {t("memory.moodPlayAll")}
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    ) : null}
                </View>

                {/* 音乐人格卡 */}
                <Pressable hitSlop={8}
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

                {/* 数据总览：先选时间范围，再看数字 */}
                <View style={styles.rangeRow}>
                    {([
                        ["all", "timeline.rangeAll"],
                        ["week", "timeline.rangeWeek"],
                        ["month", "timeline.rangeMonth"],
                    ] as const).map(([key, labelKey]) => {
                        const active = range === key;
                        return (
                            <Pressable hitSlop={8}
                                key={key}
                                accessibilityRole="button"
                                accessibilityState={{ selected: active }}
                                accessibilityLabel={t(labelKey)}
                                onPress={() => setRange(key)}
                                style={({ pressed }) => [
                                    styles.rangeChip,
                                    {
                                        backgroundColor: active ? palette.accent : palette.surfaceFuse,
                                        borderColor: active ? palette.accent : palette.divider,
                                        opacity: pressed ? 0.8 : 1,
                                    },
                                ]}>
                                <Text
                                    style={[
                                        styles.rangeText,
                                        { color: active ? palette.onAccent : palette.textSecondary },
                                    ]}>
                                    {t(labelKey)}
                                </Text>
                            </Pressable>
                        );
                    })}
                </View>
                <View style={[styles.card, card]}>
                    <View style={styles.statGrid}>
                        <View style={styles.statBlock}>
                            <Text
                                style={[styles.statValue, { color: palette.accent }]}>
                                {formatListenDuration(rangeStats.listenMs)}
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
                                value={rangeStats.playCount}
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
                                value={rangeStats.trackCount}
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
                        {nextBadge ? (
                            <Pressable hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel={t("memory.milestone")}
                                onPress={() => setBadgeDetail(nextBadge)}
                                style={({ pressed }) => [
                                    styles.milestoneRow,
                                    { opacity: pressed ? 0.8 : 1 },
                                ]}>
                                <View style={styles.milestoneHeaderRow}>
                                    <View style={styles.milestoneBody}>
                                        <Text
                                            style={[
                                                styles.milestoneCaption,
                                                { color: palette.textTertiary },
                                            ]}>
                                            {t("memory.milestone")}
                                        </Text>
                                        <Text
                                            style={[styles.milestoneTitle, { color: palette.text }]}>
                                            {t(nextBadge.nameKey, nextBadge.nameParams)}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[styles.milestoneRemain, { color: palette.accent }]}>
                                        {nextBadge.remaining
                                            ? t("memory.milestoneRemain", {
                                                  value: nextBadge.remaining.value,
                                                  unit: t(nextBadge.remaining.unitKey),
                                              })
                                            : `${Math.round(nextBadge.progress * 100)}%`}
                                    </Text>
                                </View>
                                <View
                                    style={[
                                        styles.milestoneBarTrack,
                                        { backgroundColor: palette.surfaceMuted },
                                    ]}>
                                    <View
                                        style={[
                                            styles.milestoneBar,
                                            {
                                                width: `${Math.max(4, Math.round(nextBadge.progress * 100))}%`,
                                                backgroundColor: palette.accent,
                                            },
                                        ]}
                                    />
                                </View>
                            </Pressable>
                        ) : (
                            <Text style={[styles.milestoneAll, { color: palette.accent }]}>
                                {t("memory.milestoneNone")}
                            </Text>
                        )}
                        <View style={[styles.badgeGrid, { marginTop: rpx(18) }]}>
                            {badges.map(badge => (
                                <Pressable hitSlop={8}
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
                            <Pressable hitSlop={8}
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
                            <Pressable hitSlop={8}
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
                            <Pressable hitSlop={8}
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
    todayCard: {
        borderRadius: rpx(28),
        borderWidth: StyleSheet.hairlineWidth,
        padding: rpx(26),
        marginBottom: rpx(4),
    },
    todayTop: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    todayCaption: {
        fontSize: rpx(22),
        fontWeight: "700",
        letterSpacing: rpx(2),
    },
    todayDaysChip: {
        paddingHorizontal: rpx(14),
        paddingVertical: rpx(6),
        borderRadius: rpx(14),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: "rgba(0,0,0,0.08)",
    },
    todayDaysText: {
        fontSize: rpx(20),
    },
    todayTitle: {
        fontSize: rpx(40),
        lineHeight: rpx(56),
        fontWeight: "800",
        marginTop: rpx(14),
    },
    todayDetail: {
        fontSize: rpx(22),
        marginTop: rpx(8),
    },
    careRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: rpx(18),
        paddingTop: rpx(16),
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: "rgba(0,0,0,0.06)",
    },
    careText: {
        flex: 1,
        fontSize: rpx(23),
        lineHeight: rpx(34),
        marginLeft: rpx(10),
    },
    memoryRow: {
        paddingRight: rpx(32),
    },
    memoryCard: {
        width: rpx(MEMORY_CARD_W),
        borderRadius: rpx(24),
        borderWidth: StyleSheet.hairlineWidth,
        padding: rpx(20),
        marginRight: rpx(MEMORY_GAP),
    },
    memoryTopRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    memoryDays: {
        fontSize: rpx(22),
        fontWeight: "700",
    },
    memoryDate: {
        fontSize: rpx(18),
    },
    memoryMinutes: {
        fontSize: rpx(30),
        fontWeight: "700",
        marginTop: rpx(14),
    },
    memoryTop: {
        fontSize: rpx(21),
        lineHeight: rpx(30),
        marginTop: rpx(8),
        minHeight: rpx(60),
    },
    replayBtn: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        paddingHorizontal: rpx(14),
        paddingVertical: rpx(8),
        borderRadius: rpx(18),
        borderWidth: StyleSheet.hairlineWidth,
        marginTop: rpx(10),
    },
    replayText: {
        fontSize: rpx(20),
        marginLeft: rpx(6),
    },
    moodColumn: {
        marginTop: rpx(2),
    },
    moodChip: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: rpx(22),
        paddingVertical: rpx(16),
        borderRadius: rpx(20),
        borderWidth: StyleSheet.hairlineWidth,
        marginBottom: rpx(10),
    },
    moodChipBody: {
        flex: 1,
    },
    moodChipLabel: {
        fontSize: rpx(26),
        fontWeight: "600",
    },
    moodChipDesc: {
        fontSize: rpx(20),
        marginTop: rpx(4),
    },
    milestoneRow: {
        paddingBottom: rpx(16),
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: "rgba(0,0,0,0.06)",
    },
    milestoneHeaderRow: {
        flexDirection: "row",
        alignItems: "flex-end",
    },
    milestoneBody: {
        flex: 1,
    },
    milestoneCaption: {
        fontSize: rpx(20),
    },
    milestoneTitle: {
        fontSize: rpx(28),
        fontWeight: "700",
        marginTop: rpx(4),
    },
    milestoneRemain: {
        fontSize: rpx(22),
        marginLeft: rpx(12),
    },
    milestoneBarTrack: {
        height: rpx(8),
        borderRadius: rpx(4),
        marginTop: rpx(12),
        overflow: "hidden",
    },
    milestoneBar: {
        height: rpx(8),
        borderRadius: rpx(4),
    },
    milestoneAll: {
        fontSize: rpx(24),
        fontWeight: "600",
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
    moodPreview: {
        marginTop: rpx(14),
        borderRadius: rpx(24),
        borderWidth: StyleSheet.hairlineWidth,
        padding: rpx(20),
    },
    moodPreviewTrack: {
        fontSize: rpx(26),
        marginBottom: rpx(8),
    },
    moodPreviewActions: {
        flexDirection: "row",
        gap: rpx(10),
        marginTop: rpx(10),
    },
    moodPreviewBtn: {
        flexGrow: 1,
        alignItems: "center",
        paddingVertical: rpx(14),
        borderRadius: rpx(999),
        borderWidth: StyleSheet.hairlineWidth,
    },
    moodPreviewBtnText: {
        fontSize: rpx(24),
        fontWeight: "600",
    },
    sheetBtn: {
        flexDirection: "row",
        alignItems: "center",
        gap: rpx(6),
        marginTop: rpx(10),
        alignSelf: "flex-start",
    },
    sheetBtnText: {
        fontSize: rpx(24),
    },
    rangeRow: {
        flexDirection: "row",
        gap: rpx(12),
        marginBottom: rpx(14),
        paddingHorizontal: rpx(4),
    },
    rangeChip: {
        paddingHorizontal: rpx(22),
        paddingVertical: rpx(10),
        borderRadius: rpx(999),
        borderWidth: StyleSheet.hairlineWidth,
    },
    rangeText: {
        fontSize: rpx(26),
        fontWeight: "600",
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
