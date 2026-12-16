/**
 * 音乐洞察（ musicTimeline 的"趣味数据"引擎）
 *
 * 全部基于本地 IPlayStatsData 计算，不联网、不上传。
 * 目标：把冰冷的统计数字变成"有反馈、有趣、想继续用"的体验——
 * - 听歌人格：根据行为给出一个有画面感的称号 + 描述
 * - 成就徽章：可解锁收集，点亮有成就感
 * - 趣味发现：最高产时段、单曲循环王、口味稳定度、听歌仪式感等
 * - 连续打卡：连续听歌天数，激励持续使用
 * - 周趋势：最近 7 天柱状数据
 * - 一段可分享的"听歌名片"文案
 */
import {
    IPlayStatsData,
    IDayStat,
    localDateKey,
} from "@ft/core/playStats";
import { extractGenres } from "@ft/utils/tasteProfile";

import type { ILanguageData } from "@ft/types/core/i18n";

/** 文案 key：数据层只产出 key 与参数，翻译交给 UI 层的 t() */
type TKey = keyof ILanguageData;
type TParams = Record<string, any>;

export interface IPersona {
    /** 稳定标识，用于图标/样式映射，不随语言变化 */
    id: string;
    titleKey: TKey;
    titleParams?: TParams;
    descKey: TKey;
    descParams?: TParams;
    /** 代表 emoji */
    emoji: string;
}

export interface IBadge {
    id: string;
    nameKey: TKey;
    nameParams?: TParams;
    descKey: TKey;
    descParams?: TParams;
    emoji: string;
    unlocked: boolean;
    /** 解锁进度 0~1，用于未解锁时展示 */
    progress: number;
    /** 还差多少解锁：点进详情/里程碑时不用再猜 */
    remaining?: { value: number; unitKey: TKey };
}

export interface IInsight {
    id: string;
    emoji: string;
    titleKey: TKey;
    /** 主数值：优先 key + 参数，否则直接展示 valueText（如歌名） */
    valueKey?: TKey;
    valueParams?: TParams;
    valueText?: string;
    descKey: TKey;
    descParams?: TParams;
}

export interface IWeekDay {
    date: string;
    labelKey: TKey;
    minutes: number;
    playCount: number;
}

const WEEK_LABELS: TKey[] = [
    "timeline.week.sun",
    "timeline.week.mon",
    "timeline.week.tue",
    "timeline.week.wed",
    "timeline.week.thu",
    "timeline.week.fri",
    "timeline.week.sat",
];

function minutesOf(ms: number): number {
    return Math.floor(ms / 60000);
}

/** 连续听歌天数（含今天；今天没听则从昨天往前算） */
export function computeStreak(dailyStats: Record<string, IDayStat>): number {
    const activeDays = Object.keys(dailyStats).filter(
        key =>
            dailyStats[key] &&
            (dailyStats[key].playCount > 0 || dailyStats[key].listenMs > 0),
    );
    if (!activeDays.length) return 0;

    const daySet = new Set(activeDays);
    const DAY = 24 * 60 * 60 * 1000;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 若今天没记录，从昨天开始算（今天还没听不应打断昨天的连续）
    let cursor = new Date(today);
    if (!daySet.has(localDateKey(today.getTime()))) {
        cursor = new Date(today.getTime() - DAY);
    }

    let streak = 0;
    while (daySet.has(localDateKey(cursor.getTime()))) {
        streak += 1;
        cursor = new Date(cursor.getTime() - DAY);
    }
    return streak;
}

/** 最近 N 天趋势 */
export function computeWeekTrend(
    dailyStats: Record<string, IDayStat>,
    days = 7,
): IWeekDay[] {
    const result: IWeekDay[] = [];
    const DAY = 24 * 60 * 60 * 1000;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    for (let i = days - 1; i >= 0; i--) {
        const d = new Date(today.getTime() - i * DAY);
        const key = localDateKey(d.getTime());
        const stat = dailyStats[key];
        result.push({
            date: key,
            labelKey: WEEK_LABELS[d.getDay()] ?? "timeline.week.sun",
            minutes: stat ? minutesOf(stat.listenMs) : 0,
            playCount: stat?.playCount ?? 0,
        });
    }
    return result;
}

/** 听歌人格：综合时长、时段偏好、重复度给出称号 */
export function computePersona(stats: IPlayStatsData): IPersona {
    const { totalListenMs, totalPlayCount, entries, hourCounts } = stats;
    const minutes = minutesOf(totalListenMs);

    // 数据太少给"初来乍到"型
    if (totalPlayCount < 3 || minutes < 10) {
        return {
            id: "explorer",
            titleKey: "persona.title.explorer",
            descKey: "persona.desc.explorer",
            emoji: "🌱",
        };
    }

    // 时段偏好
    const night = hourCounts.slice(0, 6).reduce((a, b) => a + b, 0);
    const lateNight = hourCounts.slice(22, 24).reduce((a, b) => a + b, 0);
    const morning = hourCounts.slice(6, 12).reduce((a, b) => a + b, 0);
    const maxHour = hourCounts.indexOf(Math.max(...hourCounts));

    // 单曲重复度：最高播放次数 / 总次数
    const topPlay = entries.length ? Math.max(...entries.map(e => e.playCount)) : 0;
    const repeatRatio = totalPlayCount ? topPlay / totalPlayCount : 0;

    if (night + lateNight > totalPlayCount * 0.35) {
        return {
            id: "thinker",
            titleKey: "persona.title.thinker",
            descKey: "persona.desc.thinker",
            descParams: { hour: maxHour },
            emoji: "🌙",
        };
    }
    if (repeatRatio > 0.3) {
        const top = entries[0];
        return {
            id: "looper",
            titleKey: "persona.title.looper",
            descKey: "persona.desc.looper",
            descParams: {
                song: top?.title,
                count: topPlay,
            },
            emoji: "🔁",
        };
    }
    if (morning > totalPlayCount * 0.4) {
        return {
            id: "waker",
            titleKey: "persona.title.waker",
            descKey: "persona.desc.waker",
            emoji: "🌅",
        };
    }
    if (minutes >= 600) {
        return {
            id: "monk",
            titleKey: "persona.title.monk",
            descKey: "persona.desc.monk",
            descParams: { minutes },
            emoji: "🧘",
        };
    }
    if (stats.uniqueTrackCount >= 40) {
        return {
            id: "curator",
            titleKey: "persona.title.curator",
            descKey: "persona.desc.curator",
            descParams: { unique: stats.uniqueTrackCount },
            emoji: "🎚️",
        };
    }
    return {
        id: "drifter",
        titleKey: "persona.title.drifter",
        descKey: "persona.desc.drifter",
        emoji: "🎧",
    };
}

/** 成就徽章 */
export function computeBadges(stats: IPlayStatsData): IBadge[] {
    const minutes = minutesOf(stats.totalListenMs);
    const streak = computeStreak(stats.dailyStats);
    const uniqueSongs = stats.uniqueTrackCount;
    const topPlay = stats.entries.length
        ? Math.max(...stats.entries.map(e => e.playCount))
        : 0;
    const nightPlays = stats.hourCounts.slice(0, 6).reduce((a, b) => a + b, 0);
    const maxHour = stats.hourCounts.indexOf(Math.max(...stats.hourCounts));
    const genres = extractGenres(stats.entries, 1);

    const badge = (
        id: string,
        emoji: string,
        condition: boolean,
        progress: number,
        descParams?: TParams,
        remaining?: { value: number; unitKey: TKey },
    ): IBadge => ({
        id,
        nameKey: `badge.${id}.name` as TKey,
        descKey: `badge.${id}.desc` as TKey,
        descParams,
        emoji,
        unlocked: condition,
        progress: Math.max(0, Math.min(1, progress)),
        remaining: condition
            ? undefined
            : remaining && remaining.value > 0
              ? remaining
              : undefined,
    });

    return [
        badge("first", "🎵", stats.totalPlayCount >= 1, Math.min(1, stats.totalPlayCount / 3), undefined,
            { value: Math.max(0, 1 - stats.totalPlayCount), unitKey: "memory.unit.plays" }),
        badge("hour", "⏳", minutes >= 180, minutes / 180, undefined,
            { value: Math.max(0, 180 - minutes), unitKey: "memory.unit.minutes" }),
        badge("tenhour", "💞", minutes >= 1800, minutes / 1800, undefined,
            { value: Math.max(0, 1800 - minutes), unitKey: "memory.unit.minutes" }),
        badge("collector", "📚", uniqueSongs >= 120, uniqueSongs / 120, undefined,
            { value: Math.max(0, 120 - uniqueSongs), unitKey: "memory.unit.songs" }),
        badge("loop", "🔁", topPlay >= 40, topPlay / 40, undefined,
            { value: Math.max(0, 40 - topPlay), unitKey: "memory.unit.plays" }),
        badge("streak7", "🔥", streak >= 14, streak / 14, undefined,
            { value: Math.max(0, 14 - streak), unitKey: "memory.unit.days" }),
        badge("nightowl", "🦉", nightPlays >= 30, nightPlays / 30, undefined,
            { value: Math.max(0, 30 - nightPlays), unitKey: "memory.unit.plays" }),
        badge("earlybird", "🐦", maxHour >= 6 && maxHour <= 8 && stats.totalPlayCount >= 30,
            stats.totalPlayCount >= 30 ? 1 : stats.totalPlayCount / 30,
            { hour: maxHour },
            { value: Math.max(0, 30 - stats.totalPlayCount), unitKey: "memory.unit.plays" }),
        badge("taste", "🎨", genres.length >= 3, Math.min(1, genres.length / 3), undefined,
            { value: Math.max(0, 3 - genres.length), unitKey: "memory.unit.genres" }),
        badge("hundred", "🏅", stats.totalPlayCount >= 300, stats.totalPlayCount / 300, undefined,
            { value: Math.max(0, 300 - stats.totalPlayCount), unitKey: "memory.unit.plays" }),
    ];
}

/** 趣味发现（把数据变成有画面感的结论） */
export function computeInsights(stats: IPlayStatsData): IInsight[] {
    const result: IInsight[] = [];
    const { totalPlayCount, totalListenMs, entries, hourCounts, dailyStats } = stats;
    if (totalPlayCount === 0) return result;

    const minutes = minutesOf(totalListenMs);
    const maxHour = hourCounts.indexOf(Math.max(...hourCounts));
    const top = entries[0];
    const longest = [...entries].sort((a, b) => b.listenMs - a.listenMs)[0];
    const streak = computeStreak(dailyStats);
    const activeDays = Object.keys(dailyStats).filter(k => {
        const day = dailyStats[k];
        return !!day && (day.playCount > 0 || day.listenMs > 0);
    }).length;
    const avgPerPlay = totalPlayCount ? Math.round(minutes / totalPlayCount) : 0;

    let hourKey: TKey = "timeline.bucket.night";
    if (maxHour < 6) hourKey = "timeline.bucket.late";
    else if (maxHour < 12) hourKey = "timeline.bucket.am";
    else if (maxHour < 14) hourKey = "timeline.bucket.noon";
    else if (maxHour < 18) hourKey = "timeline.bucket.pm";

    result.push({
        id: "peak",
        emoji: "🕰️",
        titleKey: "insight.peak.title",
        valueKey: hourKey,
        descKey: "insight.peak.desc",
        descParams: { count: hourCounts[maxHour] },
    });

    if (top) {
        result.push({
            id: "loop",
            emoji: "🔁",
            titleKey: "insight.loop.title",
            valueText: top.title,
            descKey: "insight.loop.desc",
            descParams: { count: top.playCount },
        });
    }

    if (longest && longest.listenMs > 0) {
        result.push({
            id: "longest",
            emoji: "⏱️",
            titleKey: "insight.longest.title",
            valueText: longest.title,
            descKey: "insight.longest.desc",
            descParams: { minutes: minutesOf(longest.listenMs) },
        });
    }

    result.push({
        id: "streak",
        emoji: "🔥",
        titleKey: "insight.streak.title",
        valueKey: "timeline.dayUnit",
        valueParams: { count: streak },
        descKey:
            streak >= 3 ? "insight.streak.desc.strong" : "insight.streak.desc.weak",
    });

    result.push({
        id: "avg",
        emoji: "🎼",
        titleKey: "insight.avg.title",
        valueKey: "timeline.minuteUnit",
        valueParams: { count: avgPerPlay },
        descKey: "insight.avg.desc",
    });

    if (activeDays > 0) {
        result.push({
            id: "days",
            emoji: "📅",
            titleKey: "insight.days.title",
            valueKey: "timeline.dayUnit",
            valueParams: { count: activeDays },
            descKey: "insight.days.desc",
        });
    }

    return result;
}

/** 生成一段可分享的"听歌名片"文案（翻译交给传入的 t） */
export function generateShareCaption(
    stats: IPlayStatsData,
    t: (key: TKey, args?: TParams) => string,
): string {
    const persona = computePersona(stats);
    const minutes = minutesOf(stats.totalListenMs);
    const top = stats.entries[0];
    const parts = [
        t("timeline.share.line1", {
            title: t(persona.titleKey, persona.titleParams),
            emoji: persona.emoji,
        }),
        t("timeline.share.line2", {
            minutes,
            count: stats.totalPlayCount,
        }),
    ];
    if (top) parts.push(t("timeline.share.line3", { song: top.title }));
    parts.push(t("timeline.share.sign"));
    return parts.join("\n");
}
