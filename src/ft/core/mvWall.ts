/**
 * MV 墙聚合层
 *
 * 优先：并发聚合各插件 getMvList 提供的全站/热门 MV 流，合并到同一候选池挑批；
 * 回退：以榜单歌曲为种子，并发逐首 getMusicMVs 反查可出的 MV，平铺成墙。
 * 候选池短期内存复用：换一批先池内洗牌，池不足/过期再后台补拉，不重复打源。
 * 跨源兜底在 listMusicMVs 内部处理。
 */
import { mapWithConcurrency, withTimeout } from '@ft/utils/asyncUtils';
import { trace } from '@ft/utils/log';

import PluginManager from '@/compat/pluginManager';

import { loadCandidateSongs } from './featuredSongs';
import { listMusicMVs } from './mv';
import { dedupeMvs, pickMvBatch, mvKey } from './mvWall.pure';

export { mvKey };

/** 一批默认展示 MV 数 */
export const MV_BATCH_SIZE = 20;
/** 插件并发度 */
const PLUGIN_CONCURRENCY = 2;
/** 单个音源请求超时（前台）：短超时先到先用 */
const SOURCE_TIMEOUT = 4000;
/** 并发反查种子数 */
const SEED_CONCURRENCY = 3;
/** 种子放大倍数：并非每首都有 MV，多取一些种子凑够一批 */
const SEED_FACTOR = 2;
/** 候选池缓存有效期（毫秒） */
const POOL_TTL = 5 * 60 * 1000;
/** 池内未展示条目低于此数视为不足，触发后台补拉 */
const POOL_REFILL_THRESHOLD = 6;

export interface IMvBatch {
    mvs: IMv.IMvItem[];
    platform: string;
    /** 候选池为空（网络 / 插件异常），调用方应进入错误态重试，而非空列表 */
    failed: boolean;
}

interface IMvPool {
    items: IMv.IMvItem[];
    fetchedAt: number;
    platform: string;
}

/** 模块级候选池：换一批复用池内洗牌，避免每次都重复打源 */
let mvPool: IMvPool | null = null;
let poolRefilling = false;

/** 并发收集各源全站 MV 流，合并去重；全空返回空列表 */
async function collectFromStream(
    page: number,
): Promise<{ mvs: IMv.IMvItem[]; platform: string }> {
    const plugins = PluginManager.getSortedPlugins();
    const settled = await mapWithConcurrency(
        plugins,
        PLUGIN_CONCURRENCY,
        async plugin => {
            const methods = plugin.methods;
            const listFn = methods?.getMvList;
            if (typeof listFn !== 'function') {
                return { mvs: [] as IMv.IMvItem[], platform: '' };
            }
            try {
                const result = await withTimeout(
                    Promise.resolve(listFn.call(methods, page)),
                    SOURCE_TIMEOUT,
                    null,
                );
                const data =
                    (result as { data?: IMv.IMvItem[] } | null)?.data ?? [];
                return { mvs: data, platform: String(plugin.platform ?? '') };
            } catch (error) {
                trace('[mvWall] getMvList fail', error, 'error');
                return { mvs: [] as IMv.IMvItem[], platform: '' };
            }
        },
    );

    const mvs = settled.flatMap(s => s.mvs);
    const platform = settled.find(s => s.platform)?.platform ?? '';
    return { mvs, platform };
}

/** 以候选池歌曲为种子，并发逐首反查可出的 MV */
async function collectFromSeeds(
    batch: number,
    size: number,
): Promise<{ mvs: IMv.IMvItem[]; platform: string }> {
    const { songs: seeds, platform } = await loadCandidateSongs();
    if (!seeds.length) return { mvs: [], platform: '' };

    const seedPerBatch = size * SEED_FACTOR;
    const start =
        (((batch * seedPerBatch) % seeds.length) + seeds.length) % seeds.length;
    const seedSlice: IMusic.IMusicItem[] = [];
    for (let i = 0; i < seedPerBatch; i += 1) {
        const seed = seeds[(start + i) % seeds.length];
        if (seed) seedSlice.push(seed);
    }

    const collected = await mapWithConcurrency(
        seedSlice,
        SEED_CONCURRENCY,
        async seed => {
            try {
                const mvs = await withTimeout(
                    Promise.resolve(listMusicMVs(seed, 1)),
                    SOURCE_TIMEOUT,
                    [],
                );
                return mvs ?? [];
            } catch (error) {
                trace('[mvWall] seed mv fail', error, 'error');
                return [] as IMv.IMvItem[];
            }
        },
    );

    return { mvs: collected.flat(), platform };
}

/** 构建候选池：优先 MV 流，空则种子反查，去重后落地 */
async function buildMvPool(batch: number, size: number): Promise<IMvPool> {
    const stream = await collectFromStream(batch + 1);
    if (stream.mvs.length) {
        return {
            items: dedupeMvs(stream.mvs),
            fetchedAt: Date.now(),
            platform: stream.platform,
        };
    }
    const seeds = await collectFromSeeds(batch, size);
    return {
        items: dedupeMvs(seeds.mvs),
        fetchedAt: Date.now(),
        platform: seeds.platform,
    };
}

/** 后台补拉候选池：不阻塞本次返回，在途去重；失败保留旧池 */
function refillMvPool(batch: number, size: number): void {
    if (poolRefilling) return;
    poolRefilling = true;
    buildMvPool(batch, size)
        .then(pool => {
            if (pool.items.length) mvPool = pool;
        })
        .catch(error => trace('[mvWall] pool refill fail', error, 'error'))
        .finally(() => {
            poolRefilling = false;
        });
}

/** 池内未展示条目数量（排除已展示键） */
function unseenCount(pool: IMvPool, excludeKeys?: ReadonlySet<string>): number {
    if (!excludeKeys || !excludeKeys.size) return pool.items.length;
    return pool.items.filter(mv => !excludeKeys.has(mvKey(mv))).length;
}

/**
 * 拉取一批 MV：先复用内存候选池洗牌，池不足/过期再聚合填池。
 * @param batch 批次序号（换一批递增），用于轮换种子切片 / 翻页
 * @param size  一批展示数量
 * @param excludeKeys 已展示 MV 键（跨批次去重），命中者优先排除
 */
export async function loadMvBatch(
    batch: number = 0,
    size: number = MV_BATCH_SIZE,
    excludeKeys?: ReadonlySet<string>,
): Promise<IMvBatch> {
    const fresh = mvPool && Date.now() - mvPool.fetchedAt < POOL_TTL;

    if (fresh && mvPool) {
        const picked = pickMvBatch(
            mvPool.items,
            size,
            Math.random,
            excludeKeys,
        );
        if (unseenCount(mvPool, excludeKeys) >= POOL_REFILL_THRESHOLD) {
            return {
                mvs: picked,
                platform: mvPool.platform,
                failed: mvPool.items.length === 0,
            };
        }
        // 池不足：先用旧池兜底返回，后台补拉，下次换一批读新池
        refillMvPool(batch, size);
        return {
            mvs: picked,
            platform: mvPool.platform,
            failed: mvPool.items.length === 0,
        };
    }

    const pool = await buildMvPool(batch, size);
    mvPool = pool;
    const picked = pickMvBatch(pool.items, size, Math.random, excludeKeys);
    trace(
        `[mvWall] ${pool.platform} pooled=${pool.items.length} picked=${picked.length}`,
    );
    return {
        mvs: picked,
        platform: pool.platform,
        failed: pool.items.length === 0,
    };
}
