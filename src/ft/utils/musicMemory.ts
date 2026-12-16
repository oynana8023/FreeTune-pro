/**
 * 音乐记忆（音乐时光机 · 互动层的计算）
 *
 * 与 musicInsights 的分工：
 * - musicInsights：把「累计数据」变成性格、徽章、趣事（偏总结）
 * - musicMemory  ：把「某一天」变成可以翻、可以点、可以再听一次的记忆（偏互动）
 *
 * 所有结论都来自本地 playStats 的真实记录，不编造：
 * - 某天没听过歌，就不会生成那天的记忆卡
 * - 「好久没听」按 lastPlayedAt 排序，确实是最近没碰过的那批
 */
import { IDayStat, IPlayStatsData, localDateKey } from "@ft/core/playStats";

import type { ILanguageData } from "@ft/types/core/i18n";

type TKey = keyof ILanguageData;
type TParams = Record<string, any>;

/** 一天记忆卡 */
export interface IMemoryDay {
    dateKey: string;
    /** 距今多少天：1 = 昨天 */
    daysAgo: number;
    minutes: number;
    playCount: number;
    /** 那天听得最多的歌；旧数据可能缺失 */
    topTitle?: string;
    topArtist?: string;
    topKey?: string;
    topCount: number;
}

/** 今天的状态（首页「今天」卡） */
export interface ITodayMoment {
    minutes: number;
    playCount: number;
    /** 累计记录过听歌的天数 = 相伴的第几天 */
    daysTogether: number;
    /** 今天是否已经开始听 */
    startedToday: boolean;
}

/** 一句关怀文案 */
export interface ICareLine {
    key: TKey;
    params?: TParams;
}

/** 心情点播 */
export type MoodId = "revisit" | "loop" | "fresh";

export interface IMoodPreset {
    id: MoodId;
    labelKey: TKey;
    descKey: TKey;
}

export const MOOD_PRESETS: IMoodPreset[] = [
    { id: "revisit", labelKey: "memory.mood.revisit", descKey: "memory.mood.revisitDesc" },
    { id: "loop", labelKey: "memory.mood.loop", descKey: "memory.mood.loopDesc" },
    { id: "fresh", labelKey: "memory.mood.fresh", descKey: "memory.mood.freshDesc" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfToday(ts: number = Date.now()): number {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
}

/** 今天：听了多久、几次、是第几天 */
export function computeTodayMoment(
    stats: IPlayStatsData,
    now: number = Date.now(),
): ITodayMoment {
    const key = localDateKey(now);
    const day = stats.dailyStats[key];
    const daysTogether = Object.keys(stats.dailyStats).filter(k => {
        const item = stats.dailyStats[k];
        return !!item && (item.playCount > 0 || item.listenMs > 0);
    }).length;
    return {
        minutes: Math.floor((day?.listenMs ?? 0) / 60000),
        playCount: day?.playCount ?? 0,
        daysTogether,
        startedToday: (day?.playCount ?? 0) > 0 || (day?.listenMs ?? 0) > 0,
    };
}

/** 最近几天（不含今天）的记忆卡，按日期倒序 */
export function computeMemories(
    stats: IPlayStatsData,
    limit = 10,
    now: number = Date.now(),
): IMemoryDay[] {
    const today = startOfToday(now);
    const todayKey = localDateKey(today);
    return Object.keys(stats.dailyStats)
        .filter(key => key !== todayKey)
        .map(key => {
            const day = stats.dailyStats[key] as IDayStat;
            // 日期键固定是 YYYY-MM-DD，拼成本地零点后再算天数，避免时区/夏令时误差累积
            const at = new Date(`${key}T00:00:00`).getTime();
            const daysAgo = Math.round((today - at) / DAY_MS);
            return {
                dateKey: key,
                daysAgo,
                minutes: Math.floor((day.listenMs ?? 0) / 60000),
                playCount: day.playCount ?? 0,
                topTitle: day.topTitle,
                topArtist: day.topArtist,
                topKey: day.topKey,
                topCount: day.topCount ?? 0,
            } satisfies IMemoryDay;
        })
        .filter(item => item.daysAgo > 0 && (item.minutes > 0 || item.playCount > 0))
        .sort((a, b) => a.daysAgo - b.daysAgo)
        .slice(0, limit);
}

/**
 * 一句关怀：按当前时刻与今天的用量挑一句，宁可少说也不瞎说。
 * 优先级：熬夜 < 今天听太久 < 连续天数 < 第一天 < 日常
 */
export function computeCareLine(
    stats: IPlayStatsData,
    streak: number,
    today: ITodayMoment,
    now: number = Date.now(),
): ICareLine {
    const hour = new Date(now).getHours();
    if (hour >= 23 || hour < 5) {
        return { key: "memory.careLate" };
    }
    if (today.minutes >= 240) {
        return { key: "memory.careLong", params: { minutes: today.minutes } };
    }
    if (streak >= 3) {
        return { key: "memory.careStreak", params: { days: streak } };
    }
    if (today.daysTogether <= 1 && !today.startedToday) {
        return { key: "memory.careFirst" };
    }
    return { key: "memory.careDefault" };
}

/**
 * 心情点播：直接从听过的歌里挑，挑法就是三种真实维度。
 * - revisit：陪伴最久（listenMs 最多）
 * - loop   ：循环最多（playCount 最多）
 * - fresh  ：好久没听（lastPlayedAt 最早）
 */
export function pickMoodTracks(
    stats: IPlayStatsData,
    mood: MoodId,
    limit = 10,
): IMusic.IMusicItem[] {
    const source = [...stats.entries];
    if (!source.length) {
        return [];
    }
    switch (mood) {
        case "loop":
            source.sort((a, b) => b.playCount - a.playCount || b.listenMs - a.listenMs);
            break;
        case "fresh":
            source.sort((a, b) => a.lastPlayedAt - b.lastPlayedAt);
            break;
        case "revisit":
        default:
            source.sort((a, b) => b.listenMs - a.listenMs || b.playCount - a.playCount);
            break;
    }
    return source.slice(0, limit).map(
        entry =>
            ({
                platform: entry.platform,
                id: entry.id,
                title: entry.title,
                artist: entry.artist,
                artwork: entry.artwork,
            }) as IMusic.IMusicItem,
    );
}

/** 记忆卡里那首歌，转成可播放的曲目（拿不到就不给按钮） */
export function memoryTrack(memory: IMemoryDay): IMusic.IMusicItem | null {
    if (!memory.topKey || !memory.topTitle) {
        return null;
    }
    const at = memory.topKey.indexOf("@");
    if (at < 0) {
        return null;
    }
    return {
        platform: memory.topKey.slice(0, at),
        id: memory.topKey.slice(at + 1),
        title: memory.topTitle,
        artist: memory.topArtist,
    } as IMusic.IMusicItem;
}
