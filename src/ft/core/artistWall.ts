/**
 * 歌手墙聚合层
 *
 * 路线：跨音源并发聚合，遍历各启用插件收集歌手（优先歌手榜 getArtistList，无该方法
 * 或结果为空时回退关键词池 search(type=artist) 并发轮换），合并到同一候选池挑批；
 * 每条歌手挂来源 `sourceHash`，详情按条目反查插件，避免跨源混排错位。
 * 换一批：先复用内存候选池洗牌/翻页，不重复打源；池不足或过期再后台补拉。
 *
 * 性能：插件间并发、单源短超时先到先用；回退关键词限量并发，不整池串行放大时延。
 */
import { mapWithConcurrency, withTimeout } from '@ft/utils/asyncUtils';
import { trace } from '@ft/utils/log';

import PluginManager from '@/compat/pluginManager';

import {
    ARTIST_KEYWORDS,
    artistKey,
    batchKeywords,
    dedupeArtists,
    normalizeArtist,
    pickArtistBatch,
} from './artistWall.pure';

/** 一批默认展示歌手数 */
export const ARTIST_BATCH_SIZE = 20;
/** 插件并发度：墙是浏览流，控制峰值并发，避免瞬时打满 JS 线程 */
const PLUGIN_CONCURRENCY = 2;
/** 单个音源请求超时（前台）：短超时先到先用，超时即跳过该源 */
const SOURCE_TIMEOUT = 4000;
/** 回退关键词路线并发度 */
const KEYWORD_CONCURRENCY = 3;
/** 回退关键词限量：一批只取少量关键词凑够数量，不再整池串行 */
const KEYWORD_LIMIT = 6;
/** 候选池缓存有效期（毫秒）：浏览流短期复用，过期重新聚合 */
const POOL_TTL = 5 * 60 * 1000;
/** 池内未展示条目低于此数视为不足，触发后台补拉 */
const POOL_REFILL_THRESHOLD = 8;

export interface IArtistBatch {
    artists: IArtist.IArtistItemBase[];
    platform: string;
    /** 兜底插件 hash（首条来源）；详情优先按条目 sourceHash / platform 反查 */
    pluginHash: string;
    /** 候选池为空（网络 / 插件异常），调用方应进入错误态重试，而非空列表 */
    failed: boolean;
}

interface IArtistPool {
    items: IArtist.IArtistItemBase[];
    fetchedAt: number;
}

/** 模块级候选池：换一批复用池内洗牌，避免每次都重复打源 */
let artistPool: IArtistPool | null = null;
/** 补拉在途标记，避免并发重复聚合 */
let poolRefilling = false;

/**
 * 从单个插件取歌手：优先歌手榜 getArtistList（热门/地区榜），无该方法或结果为空时
 * 回退关键词池 search(type=artist) 并发轮换。单关键词失败/空跳过，不影响其余。
 */
async function listFromPlugin(
    plugin: ReturnType<typeof PluginManager.getSortedPlugins>[number],
    keywords: string[],
    page: number,
): Promise<IArtist.IArtistItemBase[]> {
    const methods = plugin.methods;
    const listFn = methods?.getArtistList;
    if (typeof listFn === 'function') {
        try {
            const result = await withTimeout(
                Promise.resolve(listFn.call(methods, page)),
                SOURCE_TIMEOUT,
                null,
            );
            const data =
                (result as { data?: IArtist.IArtistItemBase[] } | null)?.data ??
                [];
            if (data.length) return data;
        } catch (error) {
            trace(
                `[artistWall] ${plugin.platform} getArtistList fail`,
                error,
                'error',
            );
        }
    }
    // 回退：关键词限量 + 并发搜索，避免整池串行放大时延
    const words = keywords.slice(0, KEYWORD_LIMIT);
    const perKeyword = await mapWithConcurrency(
        words,
        KEYWORD_CONCURRENCY,
        async keyword => {
            try {
                const result = await withTimeout(
                    Promise.resolve(methods?.search?.(keyword, 1, 'artist')),
                    SOURCE_TIMEOUT,
                    null,
                );
                return (result?.data ?? []) as IArtist.IArtistItemBase[];
            } catch (error) {
                trace(
                    `[artistWall] ${plugin.platform} search fail: ${keyword}`,
                    error,
                    'error',
                );
                return [];
            }
        },
    );
    return perKeyword.flat();
}

/** 并发聚合各源歌手并去重，构建候选池 */
async function buildArtistPool(batch: number): Promise<IArtistPool> {
    const keywords = batchKeywords(
        batch,
        Math.min(ARTIST_BATCH_SIZE, ARTIST_KEYWORDS.length),
    );
    const plugins = PluginManager.getSortedPlugins();
    const page = batch + 1;

    const settled = await mapWithConcurrency(
        plugins,
        PLUGIN_CONCURRENCY,
        async plugin => {
            const artists = await listFromPlugin(plugin, keywords, page).catch(
                () => [],
            );
            return {
                artists,
                sourceHash: String(plugin.hash ?? ''),
                platform: String(plugin.platform ?? ''),
            };
        },
    );

    const collected: IArtist.IArtistItemBase[] = [];
    for (const source of settled) {
        for (const raw of source.artists) {
            const normalized = normalizeArtist({
                ...raw,
                platform: raw.platform || source.platform,
                sourceHash: source.sourceHash,
            });
            if (normalized) collected.push(normalized);
        }
    }
    return { items: dedupeArtists(collected), fetchedAt: Date.now() };
}

/** 后台补拉候选池：不阻塞本次返回，在途去重；失败保留旧池 */
function refillArtistPool(batch: number): void {
    if (poolRefilling) return;
    poolRefilling = true;
    buildArtistPool(batch)
        .then(pool => {
            if (pool.items.length) artistPool = pool;
        })
        .catch(error => trace('[artistWall] pool refill fail', error, 'error'))
        .finally(() => {
            poolRefilling = false;
        });
}

/** 池内未展示条目数量（排除已展示键） */
function unseenCount(
    pool: IArtistPool,
    excludeKeys?: ReadonlySet<string>,
): number {
    if (!excludeKeys || !excludeKeys.size) return pool.items.length;
    return pool.items.filter(a => !excludeKeys.has(artistKey(a))).length;
}

/**
 * 拉取一批歌手：先复用内存候选池洗牌，池不足/过期再聚合填池。
 * @param batch 批次序号（换一批递增），用于轮换关键词切片 / 翻页
 * @param size  一批展示数量
 * @param excludeKeys 已展示歌手键（跨批次去重），命中者优先排除
 */
export async function loadArtistBatch(
    batch: number = 0,
    size: number = ARTIST_BATCH_SIZE,
    excludeKeys?: ReadonlySet<string>,
): Promise<IArtistBatch> {
    const poolFresh =
        artistPool && Date.now() - artistPool.fetchedAt < POOL_TTL;

    if (poolFresh && artistPool) {
        const picked = pickArtistBatch(
            artistPool.items,
            size,
            Math.random,
            excludeKeys,
        );
        if (unseenCount(artistPool, excludeKeys) >= POOL_REFILL_THRESHOLD) {
            return toBatch(picked, artistPool.items);
        }
        // 池不足：先用旧池兜底返回，后台补拉，下次换一批读新池
        refillArtistPool(batch);
        return toBatch(picked, artistPool.items);
    }

    const pool = await buildArtistPool(batch);
    artistPool = pool;
    const picked = pickArtistBatch(pool.items, size, Math.random, excludeKeys);
    trace(`[artistWall] pooled=${pool.items.length} picked=${picked.length}`);
    return toBatch(picked, pool.items);
}

function toBatch(
    artists: IArtist.IArtistItemBase[],
    pool: IArtist.IArtistItemBase[],
): IArtistBatch {
    const first = pool[0];
    return {
        artists,
        platform: String(first?.platform ?? ''),
        pluginHash: first?.sourceHash ?? '',
        failed: pool.length === 0,
    };
}
