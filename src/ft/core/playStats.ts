import i18n from '@ft/i18n';
import { safeParse, safeStringify } from '@ft/utils/jsonUtil';
import { atom, getDefaultStore, useAtomValue } from 'jotai';

import { getOrCreateMMKV } from '@/infra/storage';

/**
 * 播放统计（"听歌时光机"的数据源）
 *
 * 记账口径：
 * - 播放次数：每次真正开始播放（trackPlayer 取流成功）记 1 次；
 *   首次升级时用「播放记录」里的曲目补一个保守基线（每首 1 次、时长 0，不编次数）
 * - 收听时长：由播放服务（src/service/index.ts）基于真实时钟上报，
 *   只在 State.Playing 时累加，锁屏/后台也能持续计时；
 *   本模块只负责累加、按天拆分、聚合与持久化。
 * - 每日聚合：按本地日期(YYYY-MM-DD)累计时长/次数，支持连续天数、周趋势等
 *
 * 存储用 MMKV 同步写；为避免每秒落盘，内存累加 + 防抖刷盘，
 * 并在切后台/退出时由 BootstrapComponent 调用 flush() 强制落盘。
 */

/** 单日聚合数据 */
export interface IDayStat {
    /** 当日收听时长（毫秒） */
    listenMs: number;
    /** 当日播放次数 */
    playCount: number;
    /**
     * 当日听得最多的那首（用于「翻一张回忆」卡片）。
     * 旧数据没有这几个字段，读取时按缺省处理即可，不需要迁移。
     */
    topKey?: string;
    topTitle?: string;
    topArtist?: string;
    topCount?: number;
}

export interface IPlayStatEntry {
    /** platform@id，同一首歌跨源的唯一键 */
    key: string;
    platform: string;
    id: string;
    title: string;
    artist?: string;
    artwork?: string;
    playCount: number;
    listenMs: number;
    lastPlayedAt: number;
}

export interface IPlayStatsData {
    /** 累计播放时长（毫秒） */
    totalListenMs: number;
    /** 累计播放次数 */
    totalPlayCount: number;
    /** 听过的不同歌曲数（不受 entries 只保留 Top200 的影响） */
    uniqueTrackCount: number;
    /** 听过的歌曲 key 集合，用于精确判重（entries 会被裁剪，不能只看 entries） */
    playedTrackKeys: string[];
    /** 按播放次数倒序 */
    entries: IPlayStatEntry[];
    /** 24 小时各时段播放次数（索引 0-23），用于「音乐时光机」时段分析 */
    hourCounts: number[];
    /** 按本地日期 YYYY-MM-DD 聚合，用于连续天数 / 周趋势 / 历史 */
    dailyStats: Record<string, IDayStat>;
    /** 首次开始统计的时间戳（毫秒），0 表示还没有数据 */
    firstPlayedAt: number;
    /** 最近一次收听的时间戳（毫秒） */
    lastPlayedAt: number;
}

const MAX_ENTRIES = 200;
/** 每日聚合最多保留天数，防止无限膨胀 */
const MAX_DAYS = 366;
const FLUSH_DELAY = 4000;

const statsStore = getOrCreateMMKV('music.PlayStats');

/** 本地日期键 YYYY-MM-DD（不用 toISOString，避免 UTC 时区偏移） */
export function localDateKey(ts: number = Date.now()): string {
    const d = new Date(ts);
    const y = d.getFullYear();
    const m = `${d.getMonth() + 1}`.padStart(2, '0');
    const day = `${d.getDate()}`.padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function cloneEmpty(): IPlayStatsData {
    return {
        totalListenMs: 0,
        totalPlayCount: 0,
        uniqueTrackCount: 0,
        playedTrackKeys: [],
        entries: [],
        hourCounts: new Array(24).fill(0),
        dailyStats: {},
        firstPlayedAt: 0,
        lastPlayedAt: 0,
    };
}

/**
 * 【关键修复】atom 初始值改为「读取持久化数据」而非空对象。
 * 旧实现 atom 初值为 EMPTY_STATS，只有播放时 recordPlay/addListenTime 才 load()，
 * 导致冷启动后未播放就进入时光机页面时展示全 0，用户误以为"关闭 APP 就清零"。
 */
const playStatsAtom = atom<IPlayStatsData>(cloneEmpty());

let cache: IPlayStatsData = cloneEmpty();
let initialized = false;
let flushTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * 兼容旧版本数据：早期没有 hourCounts / dailyStats 字段。
 * - hourCounts 缺失且 totalPlayCount>0：把历史播放数归入当前小时，保证总数自洽。
 * - dailyStats 缺失：尝试从 entries.lastPlayedAt 归并出历史日期（近似），
 *   无法还原时长分布则至少保证次数不矛盾。
 */
function normalizeHourCounts(
    raw: number[] | undefined,
    fallbackTotalPlayCount = 0,
): number[] {
    const result = new Array(24).fill(0);
    if (Array.isArray(raw) && raw.some(n => Number(n) > 0)) {
        for (let i = 0; i < 24; i++) {
            result[i] = Math.max(0, Math.floor(Number(raw[i]) || 0));
        }
        return result;
    }
    if (fallbackTotalPlayCount > 0) {
        result[new Date().getHours()] = Math.floor(fallbackTotalPlayCount);
    }
    return result;
}

function normalizeDailyStats(
    raw: Record<string, IDayStat> | undefined,
    entries: IPlayStatEntry[],
): Record<string, IDayStat> {
    const result: Record<string, IDayStat> = {};
    if (raw && typeof raw === 'object') {
        Object.keys(raw).forEach(key => {
            const v = raw[key];
            if (typeof v === 'object' && v) {
                const day: IDayStat = {
                    listenMs: Math.max(0, Number(v.listenMs) || 0),
                    playCount: Math.max(0, Number(v.playCount) || 0),
                };
                // 「当日最常听」是可选字段：旧数据没有就别凭空造，UI 会退化成只有数字的卡片
                if (typeof v.topKey === 'string' && v.topKey) {
                    day.topKey = v.topKey;
                    if (typeof v.topTitle === 'string')
                        day.topTitle = v.topTitle;
                    if (typeof v.topArtist === 'string')
                        day.topArtist = v.topArtist;
                    day.topCount = Math.max(0, Number(v.topCount) || 0);
                }
                result[key] = day;
            }
        });
    }
    // 旧数据没有 dailyStats：从每首歌的 lastPlayedAt 归并次数（时长无法按天还原，仅补次数）
    if (!Object.keys(result).length && entries.length) {
        entries.forEach(entry => {
            if (!entry.lastPlayedAt) return;
            const key = localDateKey(entry.lastPlayedAt);
            if (!result[key]) result[key] = { listenMs: 0, playCount: 0 };
            result[key].playCount += Math.max(0, entry.playCount || 0);
        });
    }
    return result;
}

function load(): IPlayStatsData {
    if (initialized) {
        return cache;
    }
    initialized = true;
    const raw = statsStore.getString('stats');
    const parsed = raw
        ? (safeParse(raw) as Partial<IPlayStatsData> | null)
        : null;
    if (parsed && Array.isArray(parsed.entries)) {
        const entries = parsed.entries;
        cache = {
            totalListenMs: Math.max(0, Number(parsed.totalListenMs) || 0),
            totalPlayCount: Math.max(0, Number(parsed.totalPlayCount) || 0),
            entries,
            // 旧数据没有 playedTrackKeys：至少用当前 entries 的 key 兜底
            uniqueTrackCount: Math.max(
                Number(parsed.uniqueTrackCount) || 0,
                Array.isArray(parsed.playedTrackKeys)
                    ? parsed.playedTrackKeys.length
                    : entries.length,
            ),
            playedTrackKeys: Array.isArray(parsed.playedTrackKeys)
                ? parsed.playedTrackKeys.filter((k): k is string => !!k)
                : entries.map(e => e.key),
            hourCounts: normalizeHourCounts(
                parsed.hourCounts,
                parsed.totalPlayCount || 0,
            ),
            dailyStats: normalizeDailyStats(parsed.dailyStats, entries),
            firstPlayedAt: Math.max(0, Number(parsed.firstPlayedAt) || 0),
            lastPlayedAt: Math.max(0, Number(parsed.lastPlayedAt) || 0),
        };
    } else {
        cache = cloneEmpty();
        seedFromHistory();
    }
    getDefaultStore().set(playStatsAtom, cache);
    return cache;
}

/**
 * 老版本从没接过统计（`PlayStats` 一直是死代码，没有任何调用方），所以升级上来必然是 0。
 * 「播放记录」里至少存了听过哪些歌 —— 用它们补一个**保守基线**：
 * 每首计 1 次、时长记 0，绝不按猜测的时长/次数编。
 * 只做一次（写 `historySeeded` 标记），之后一切以真实播放为准。
 */
function seedFromHistory() {
    if (statsStore.getBoolean('historySeeded')) {
        return;
    }
    let history: IMusic.IMusicItem[] = [];
    try {
        const historyStore = getOrCreateMMKV('music.MusicHistory');
        const raw = historyStore.getString('history');
        const parsed = raw ? safeParse(raw) : null;
        if (Array.isArray(parsed)) {
            history = parsed as IMusic.IMusicItem[];
        }
    } catch {
        history = [];
    }
    statsStore.set('historySeeded', true);
    if (!history.length) {
        return;
    }
    const now = Date.now();
    history.forEach(item => {
        if (!item || !item.id) return;
        const key = entryKey(item);
        if (cache.playedTrackKeys.includes(key)) return;
        cache.entries.push({
            key,
            platform: item.platform ?? 'local',
            id: item.id,
            title: item.title ?? '',
            artist: item.artist,
            artwork: item.artwork,
            playCount: 1,
            listenMs: 0,
            lastPlayedAt: now,
        });
        cache.playedTrackKeys.push(key);
        cache.totalPlayCount += 1;
    });
    cache.uniqueTrackCount = cache.playedTrackKeys.length;
    cache.firstPlayedAt = now;
    cache.lastPlayedAt = now;
    cache.entries.sort((a, b) => b.playCount - a.playCount);
    if (cache.entries.length > MAX_ENTRIES) {
        cache.entries.length = MAX_ENTRIES;
    }
    flush();
}

// 模块加载即读取磁盘数据到 atom，保证任意页面首次进入就能看到历史统计
load();

function flush() {
    if (flushTimer) {
        clearTimeout(flushTimer);
        flushTimer = null;
    }
    statsStore.set('stats', safeStringify(cache));
    // 只在刷盘时推给 UI，避免每秒重渲染
    getDefaultStore().set(playStatsAtom, {
        ...cache,
        entries: [...cache.entries],
        playedTrackKeys: [...cache.playedTrackKeys],
    });
}

function scheduleFlush() {
    if (flushTimer) {
        return;
    }
    flushTimer = setTimeout(() => {
        flushTimer = null;
        flush();
    }, FLUSH_DELAY);
}

function entryKey(item: IMusic.IMusicItem) {
    return `${item.platform ?? 'local'}@${item.id}`;
}

/** 确保某日聚合项存在 */
function ensureDay(key: string): IDayStat {
    if (!cache.dailyStats[key]) {
        cache.dailyStats[key] = { listenMs: 0, playCount: 0 };
    }
    return cache.dailyStats[key];
}

/** 裁剪过期的每日聚合，控制体积 */
function trimDays() {
    const keys = Object.keys(cache.dailyStats).sort();
    if (keys.length > MAX_DAYS) {
        keys.slice(0, keys.length - MAX_DAYS).forEach(key => {
            delete cache.dailyStats[key];
        });
    }
}

const PlayStats = {
    /** 记录一次播放（取流成功时调用） */
    recordPlay(item: IMusic.IMusicItem) {
        load();
        const key = entryKey(item);
        let entry = cache.entries.find(it => it.key === key);
        if (!entry) {
            entry = {
                key,
                platform: item.platform ?? 'local',
                id: item.id,
                title: item.title,
                artist: item.artist,
                artwork: item.artwork,
                playCount: 0,
                listenMs: 0,
                lastPlayedAt: 0,
            };
            cache.entries.push(entry);
        }
        entry.title = item.title || entry.title;
        entry.artist = item.artist ?? entry.artist;
        entry.artwork = item.artwork ?? entry.artwork;
        entry.playCount += 1;

        const now = Date.now();
        entry.lastPlayedAt = now;
        cache.lastPlayedAt = now;
        if (!cache.firstPlayedAt) {
            cache.firstPlayedAt = now;
        }
        cache.totalPlayCount += 1;
        // 去重计数：entries 只保留 Top200，不能用 entries.length 表示“听过多少首”
        if (!cache.playedTrackKeys.includes(key)) {
            cache.playedTrackKeys.push(key);
            cache.uniqueTrackCount += 1;
        }
        // 时段统计：按本地时间的小时累加
        const hour = new Date().getHours();
        cache.hourCounts[hour] = (cache.hourCounts[hour] ?? 0) + 1;
        // 每日聚合
        const day = ensureDay(localDateKey(now));
        day.playCount += 1;
        // 当日听得最多的那首：只记标题/歌手，不存整份曲目，体积可控
        if (day.topKey === key) {
            day.topCount = (day.topCount ?? 0) + 1;
        } else if (!day.topKey || (day.topCount ?? 0) <= entry.playCount) {
            day.topKey = key;
            day.topTitle = item.title;
            day.topArtist = item.artist;
            day.topCount = Math.max(1, day.topCount ?? 0);
        }

        // 只保留播放最多的前 N 首
        cache.entries.sort((a, b) => b.playCount - a.playCount);
        if (cache.entries.length > MAX_ENTRIES) {
            cache.entries.length = MAX_ENTRIES;
        }
        trimDays();
        scheduleFlush();
    },

    /** 累加收听时长（毫秒），item 用于把时长记到具体歌曲与当日 */
    addListenTime(ms: number, item?: IMusic.IMusicItem | null) {
        if (!(ms > 0)) {
            return;
        }
        load();
        const now = Date.now();
        cache.totalListenMs += ms;
        cache.lastPlayedAt = now;
        if (!cache.firstPlayedAt) {
            cache.firstPlayedAt = now;
        }
        // 跨零点拆分：一段收听可能跨天，不能全部记到结算时刻所在的那一天
        const start = now - ms;
        const todayStart = new Date(now).setHours(0, 0, 0, 0);
        if (start < todayStart) {
            const yesterdayMs = Math.min(ms, todayStart - start);
            ensureDay(localDateKey(start)).listenMs += yesterdayMs;
            ensureDay(localDateKey(now)).listenMs += ms - yesterdayMs;
        } else {
            ensureDay(localDateKey(now)).listenMs += ms;
        }
        if (item) {
            const entry = cache.entries.find(it => it.key === entryKey(item));
            if (entry) {
                entry.listenMs += ms;
                entry.lastPlayedAt = now;
            }
        }
        scheduleFlush();
    },

    /** 立刻落盘（退出/切后台时调用） */
    flush,

    get stats(): IPlayStatsData {
        return load();
    },

    reset() {
        cache = cloneEmpty();
        flush();
    },
};

export { PlayStats };

export function usePlayStats(): IPlayStatsData {
    // load() 已在模块加载时执行；保险起见首次订阅时再确保一次
    load();
    return useAtomValue(playStatsAtom);
}

/** 累计收听时长格式化为「x 小时 y 分」 */
export function formatListenDuration(ms: number): string {
    const totalMinutes = Math.floor(ms / 60000);
    if (totalMinutes < 1) {
        return ms > 0
            ? i18n.t('musicTimeline.duration.lessThanMinute')
            : i18n.t('musicTimeline.duration.zero');
    }
    if (totalMinutes < 60) {
        return i18n.t('musicTimeline.duration.minutes', {
            count: totalMinutes,
        });
    }
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return minutes
        ? i18n.t('musicTimeline.duration.hours', { h: hours, m: minutes })
        : i18n.t('musicTimeline.duration.hoursOnly', { h: hours });
}

/** 紧凑格式：用于徽章/小卡片，如 "1.2万分钟" */
export function formatCompactDuration(ms: number): string {
    const minutes = Math.floor(ms / 60000);
    if (minutes < 10000) return `${minutes}`;
    return i18n.t('musicTimeline.duration.tenThousand', {
        value: (minutes / 10000).toFixed(1),
    });
}

export default PlayStats;
