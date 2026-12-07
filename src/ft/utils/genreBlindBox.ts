/**
 * 曲风盲盒 · 全音源通用适配层
 *
 * 设计目标（用户要求）：
 *  - 不绑定/写死任何单一音源：用户导入的音源是任意、不可控的。
 *  - 通用适配每一种音源：只要音源运行时给出「榜单分组 / 榜单标题 / 推荐歌单标签」
 *    里带可识别曲风关键词的数据，就能纳入盲盒池；新增音源无需改代码。
 *  - 曲风完全由音源运行时数据决定；识别不到的来源自动跳过，互不影响。
 *
 * 识别策略（纯关键词匹配，零音源耦合）：
 *  1) getTopLists() 的分组标题 / 榜单标题
 *  2) getRecommendSheetTags() 的分组标题 / tag 名
 *  匹配到曲风 → 用该音源对应能力拉歌。
 *
 * 结果做 stale-while-revalidate 缓存，复用 queryCache，冷启动秒出。
 */

import { mapWithConcurrency, withTimeout } from "@ft/utils/asyncUtils";
import {
    getDiscoverCacheKey,
    getMemoryCache,
    setMemoryCache,
} from "@ft/utils/discoverPrefetch";
import { CACHE_TTL, readEnvelope, writeCache } from "@ft/utils/queryCache";

import PluginManager from "@/compat/pluginManager";

import type { ILanguageData } from "@ft/types/core/i18n";

type TPlugin = NonNullable<ReturnType<typeof PluginManager.getByHash>>;

/** 单个曲风盲盒 */
export interface IGenreBlindBox {
    /** 稳定曲风标识，不随语言变化 */
    genreId: string;
    nameKey: keyof ILanguageData;
    descKey: keyof ILanguageData;
    musicList: IMusic.IMusicItem[];
    cover?: string;
    platform: string;
    key: string;
}

/**
 * 通用曲风词典：关键词(小写包含匹配) → 展示名 + 文案。
 * 覆盖中文音源（QQ/网易云/酷狗/夏风等）与英文音源（Audius 等）常见命名。
 */
const GENRE_DICT: Array<{
    id: string;
    nameKey: keyof ILanguageData;
    descKey: keyof ILanguageData;
    keywords: string[];
}> = [
    { id: "guofeng", nameKey: "genre.guofeng", descKey: "genre.desc.guofeng", keywords: ["国风", "古风", "中国风", "国潮", "guofeng"] },
    { id: "pop", nameKey: "genre.pop", descKey: "genre.desc.pop", keywords: ["流行", "热歌", "金曲", "pop"] },
    { id: "rock", nameKey: "genre.rock", descKey: "genre.desc.rock", keywords: ["摇滚", "金属", "朋克", "rock", "metal", "punk"] },
    { id: "folk", nameKey: "genre.folk", descKey: "genre.desc.folk", keywords: ["民谣", "folk", "acoustic"] },
    { id: "electronic", nameKey: "genre.electronic", descKey: "genre.desc.electronic", keywords: ["电子", "电音", "舞曲", "edm", "electronic", "techno", "house", "dj"] },
    { id: "rap", nameKey: "genre.rap", descKey: "genre.desc.rap", keywords: ["嘻哈", "说唱", "rap", "hip-hop", "hiphop", "hip hop", "trap"] },
    { id: "jazz", nameKey: "genre.jazz", descKey: "genre.desc.jazz", keywords: ["爵士", "蓝调", "布鲁斯", "jazz", "blues"] },
    { id: "classical", nameKey: "genre.classical", descKey: "genre.desc.classical", keywords: ["古典", "交响", "classical", "orchestral"] },
    { id: "light", nameKey: "genre.light", descKey: "genre.desc.light", keywords: ["轻音乐", "纯音乐", "钢琴曲", "instrumental", "piano"] },
    { id: "rnb", nameKey: "genre.rnb", descKey: "genre.desc.rnb", keywords: ["r&b", "rnb", "节奏布鲁斯", "soul", "灵魂乐"] },
    { id: "healing", nameKey: "genre.healing", descKey: "genre.desc.healing", keywords: ["治愈", "温暖", "安静", "睡眠", "助眠", "ambient", "氛围", "lo-fi", "lofi", "chill"] },
    { id: "acg", nameKey: "genre.acg", descKey: "genre.desc.acg", keywords: ["动漫", "二次元", "动画", "acg", "ost", "原声", "soundtrack"] },
    { id: "country", nameKey: "genre.country", descKey: "genre.desc.country", keywords: ["乡村", "田园", "country"] },
    { id: "latin", nameKey: "genre.latin", descKey: "genre.desc.latin", keywords: ["拉丁", "latin", "salsa", "reggaeton"] },
    { id: "world", nameKey: "genre.world", descKey: "genre.desc.world", keywords: ["世界音乐", "民族", "world", "worldwide"] },
];

function matchGenre(
    ...titles: Array<string | undefined>
): Pick<IGenreBlindBox, "genreId" | "nameKey" | "descKey"> | null {
    const text = titles.filter(Boolean).join(" ").toLowerCase();
    if (!text.trim()) return null;
    for (const g of GENRE_DICT) {
        if (g.keywords.some(k => text.includes(k.toLowerCase()))) {
            return { genreId: g.id, nameKey: g.nameKey, descKey: g.descKey };
        }
    }
    return null;
}

function coverOf(list: IMusic.IMusicItem[]): string | undefined {
    for (const m of list) {
        if (typeof m?.artwork === "string" && m.artwork.length > 0) return m.artwork;
    }
    return undefined;
}

const REQ_TIMEOUT = 6000;
const CONCURRENCY = 2;
const MAX_SOURCES = 14;

interface IGenreSource {
    plugin: TPlugin;
    platform: string;
    genreId: string;
    nameKey: keyof ILanguageData;
    descKey: keyof ILanguageData;
    kind: "topList" | "tag";
    ref: IMusic.IMusicSheetItemBase;
    key: string;
}

/** 从所有启用音源收集「曲风来源」（只识别，不拉歌，快） */
async function collectGenreSources(): Promise<IGenreSource[]> {
    const plugins = PluginManager.getSortedPluginsWithAbility("getTopLists");
    const sources: IGenreSource[] = [];

    await mapWithConcurrency(plugins, CONCURRENCY, async plugin => {
        const platform = plugin.platform;

        // 1) 榜单
        let groups: IMusic.IMusicSheetGroupItem[] = [];
        try {
            groups = await withTimeout(
                PluginManager.callPluginMethod<IMusic.IMusicSheetGroupItem[]>(
                    plugin,
                    ["getTopLists"],
                    [],
                    [],
                ),
                REQ_TIMEOUT,
                [] as IMusic.IMusicSheetGroupItem[],
            );
        } catch {
            groups = [];
        }
        (groups ?? []).forEach((group: IMusic.IMusicSheetGroupItem) => {
            (group?.data ?? []).forEach((board: IMusic.IMusicSheetItemBase) => {
                const hit = matchGenre(group?.title, board?.title);
                if (hit && board?.id) {
                    sources.push({
                        plugin, platform,
                        genreId: hit.genreId,
                        nameKey: hit.nameKey, descKey: hit.descKey,
                        kind: "topList", ref: board,
                        key: `${platform}|top|${board.id}`,
                    });
                }
            });
        });

        // 2) 推荐歌单标签（pinned 是 tag 数组；data 是分组，每组 data 是 tag 数组）
        try {
            const tags = await withTimeout(
                PluginManager.callPluginMethod<IPlugin.IGetRecommendSheetTagsResult>(
                    plugin,
                    ["getRecommendSheetTags", "getRecommendPlaylistTags"],
                    [],
                    { data: [] } as IPlugin.IGetRecommendSheetTagsResult,
                ),
                REQ_TIMEOUT,
                { data: [] } as IPlugin.IGetRecommendSheetTagsResult,
            );
            const pinned = (tags?.pinned ?? []) as IMusic.IMusicSheetItemBase[];
            pinned.forEach((tag: IMusic.IMusicSheetItemBase) => {
                const hit = matchGenre((tag as any)?.title);
                if (hit && tag?.id) {
                    sources.push({
                        plugin, platform,
                        genreId: hit.genreId,
                        nameKey: hit.nameKey, descKey: hit.descKey,
                        kind: "tag", ref: tag,
                        key: `${platform}|tag|${tag.id}`,
                    });
                }
            });
            (tags?.data ?? []).forEach((group: IMusic.IMusicSheetGroupItem) => {
                (group?.data ?? []).forEach((tag: IMusic.IMusicSheetItemBase) => {
                    const hit = matchGenre((tag as any)?.title);
                    if (hit && tag?.id) {
                        sources.push({
                            plugin, platform,
                            genreId: hit.genreId,
                        nameKey: hit.nameKey, descKey: hit.descKey,
                            kind: "tag", ref: tag,
                            key: `${platform}|tag|${tag.id}`,
                        });
                    }
                });
            });
        } catch {
            /* 单音源无标签能力，跳过 */
        }
    });

    // 同一音源+同一曲风只留一个，避免「国风热门」与「国风tag」重复
    const seen = new Set<string>();
    return sources.filter(s => {
        const k = `${s.platform}|${s.genreId}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
    }).slice(0, MAX_SOURCES);
}

/** 从一个曲风来源拉曲目 */
async function musicOfSource(source: IGenreSource): Promise<IGenreBlindBox | null> {
    let list: IMusic.IMusicItem[] = [];
    try {
        if (source.kind === "topList") {
            const detail = await withTimeout(
                Promise.resolve(
                    source.plugin.methods?.getTopListDetail?.(
                        source.ref as IMusic.IMusicSheetItemBase, 1,
                    ),
                ),
                REQ_TIMEOUT,
                null,
            );
            list = detail?.musicList ?? [];
        } else {
            const res = await withTimeout(
                PluginManager.callPluginMethod<ICommon.PaginationResponse<IMusic.IMusicSheetItemBase> | null>(
                    source.plugin,
                    ["getRecommendSheetsByTag", "getRecommendPlaylistsByTag"],
                    [source.ref, 1],
                    null,
                ),
                REQ_TIMEOUT,
                null,
            );
            const firstSheet = res?.data?.[0];
            if (firstSheet?.id) {
                const detail = await withTimeout(
                    PluginManager.callPluginMethod<IPlugin.ISheetInfoResult | null>(
                        source.plugin,
                        ["getMusicSheetInfo", "getPlaylistInfo"],
                        [
                            { ...firstSheet, musicList: firstSheet?.musicList ?? [] },
                            1,
                        ],
                        null,
                    ),
                    REQ_TIMEOUT,
                    null,
                );
                list = detail?.musicList ?? [];
            }
        }
    } catch {
        return null;
    }

    const usable = list.filter(m => !!m?.id).slice(0, 20);
    if (!usable.length) return null;
    return {
        genreId: source.genreId,
        nameKey: source.nameKey,
        descKey: source.descKey,
        musicList: usable,
        cover: coverOf(usable),
        platform: source.platform,
        key: source.key,
    };
}

function cacheKey(): string {
    return getDiscoverCacheKey("genreBlindBox") + ":v2";
}

export function getGenreBlindBoxesSync(): IGenreBlindBox[] {
    const mem = getMemoryCache<IGenreBlindBox[]>(cacheKey());
    if (mem?.length) return mem;
    const env = readEnvelope<IGenreBlindBox[]>(cacheKey());
    if (env?.data?.length) return env.data;
    return [];
}

export async function fetchGenreBlindBoxes(): Promise<IGenreBlindBox[]> {
    const sources = await collectGenreSources();
    if (!sources.length) return [];
    const boxes = (
        await mapWithConcurrency(sources, CONCURRENCY, musicOfSource)
    ).filter((b): b is IGenreBlindBox => !!b && b.musicList.length > 0);
    if (boxes.length) {
        setMemoryCache(cacheKey(), boxes);
        writeCache(cacheKey(), boxes);
    }
    return boxes;
}

/** stale-while-revalidate：新鲜缓存直接出，过期/空则后台刷新 */
export function ensureGenreBlindBoxes(): Promise<IGenreBlindBox[]> {
    const cached = getGenreBlindBoxesSync();
    const env = readEnvelope<IGenreBlindBox[]>(cacheKey());
    if (cached.length && env && Date.now() - env.ts < CACHE_TTL.DISCOVER) {
        return Promise.resolve(cached);
    }
    return fetchGenreBlindBoxes()
        .then(fresh => (fresh.length ? fresh : cached))
        .catch(() => cached);
}

/** 洗牌取一个盲盒；excludeKey 保证「换一批」不重复 */
/**
 * 曲风偏好权重：面向中文用户的口味排序。
 * 国风 / 流行 / 华语系（民谣、治愈、嘻哈）加权，拉丁 / 乡村 / 世界音乐降权，
 * 避免「随机心动」频繁抽到国外小语种曲风。
 */
const GENRE_WEIGHT: Record<string, number> = {
    guofeng: 4,
    pop: 3.5,
    folk: 2.5,
    healing: 2,
    rap: 1.8,
    rnb: 1.5,
    rock: 1.2,
    electronic: 1,
    light: 1,
    classical: 0.8,
    jazz: 0.7,
    acg: 0.8,
    country: 0.4,
    latin: 0.35,
    world: 0.3,
};

export function pickBlindBox(
    boxes: IGenreBlindBox[],
    excludeKey?: string,
): IGenreBlindBox | null {
    if (!boxes.length) return null;
    let pool = boxes;
    if (boxes.length > 1 && excludeKey) {
        const others = boxes.filter(b => b.key !== excludeKey);
        if (others.length) pool = others;
    }
    const weights = pool.map(b => GENRE_WEIGHT[b.genreId] ?? 1);
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
        r -= weights[i] ?? 1;
        if (r <= 0) return pool[i] ?? null;
    }
    return pool[pool.length - 1] ?? null;
}

/** 智能换曲风：优先挑与当前不同曲风名的盒子，避免连续重复同一个曲风 */
export function pickBlindBoxByGenre(
    boxes: IGenreBlindBox[],
    currentGenre?: string,
): IGenreBlindBox | null {
    if (!boxes.length) return null;
    const others = currentGenre
        ? boxes.filter(b => b.genreId !== currentGenre)
        : boxes;
    return pickBlindBox(others.length ? others : boxes);
}
