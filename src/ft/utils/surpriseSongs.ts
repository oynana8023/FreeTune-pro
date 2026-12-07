import {
    mapWithConcurrency,
    withTimeout,
    withTimeoutKeepFetching,
} from "@ft/utils/asyncUtils";
import {
    getDiscoverCacheKey,
    getMemoryCache,
    writeDiscoverCache,
} from "@ft/utils/discoverPrefetch";
import { readEnvelope } from "@ft/utils/queryCache";

import PluginManager from "@/compat/pluginManager";

/**
 * 「每日惊喜」数据源：从所有已安装音源插件的排行榜里随机抽歌。
 *
 * 每个插件随机抽最多 4 个榜单的第一页，合并、按 platform-id 去重、
 * 洗牌后截取。随机才惊喜，所以不做任何热度加权。
 *
 * 缓存策略（stale-while-revalidate）：
 * - 拉取结果按「当前启用的插件指纹」持久化到 MMKV，冷启动先秒出缓存，
 *   只有缓存过期/为空时才真正走网络；过期数据先展示、后台静默刷新。
 * - 这样重启 App 不再每次都重新请求所有插件榜单，显著加快首屏。
 * - Banner 与「每日惊喜」页共用同一份持久化列表，进入页面不会「货不对板」。
 */

/** 简单洗牌（Fisher-Yates） */
function shuffle<T>(list: T[]): T[] {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j] as T, arr[i] as T];
    }
    return arr;
}

/** 缓存 key（统一由 discoverPrefetch 计算，保证预热能读到） */
function cacheKey(): string {
    return getDiscoverCacheKey("surpriseSongs");
}

/** 单个插件/单次榜单请求的超时上限（毫秒）——防止请求 hang 住拖死刷新 */
const REQ_TIMEOUT = 6000;
/** 并发上限：避免一次刷新发起几十个请求把 JS 线程打满 */
const CONCURRENCY = 2;

/** 真正走网络：受控并发遍历插件榜单随机抽歌，每个请求都有超时保护 */
async function fetchFromNetwork(count: number): Promise<IMusic.IMusicItem[]> {
    const plugins = PluginManager.getSortedPluginsWithAbility("getTopLists");

    // 并发上限 + 超时：既快又不会瞬时打满线程；单个请求 hang 也会在 6s 内结束
    const perPlugin = await mapWithConcurrency(
        plugins,
        CONCURRENCY,
        async plugin => {
            try {
                const groups = await withTimeout(
                    Promise.resolve(plugin.methods?.getTopLists?.()),
                    REQ_TIMEOUT,
                    [] as IMusic.IMusicSheetGroupItem[],
                );
                const boards = (groups ?? []).flatMap(g => g?.data ?? []);
                const picked = shuffle(boards).slice(0, 4);
                const details = await mapWithConcurrency(
                    picked,
                    CONCURRENCY,
                    board =>
                        withTimeout(
                            Promise.resolve(
                                plugin.methods?.getTopListDetail?.(board, 1),
                            ).catch(() => null),
                            REQ_TIMEOUT,
                            null,
                        ),
                );
                return details.flatMap(d => d?.musicList ?? []);
            } catch {
                return [] as IMusic.IMusicItem[];
            }
        },
    );
    const collected = perPlugin.flat();

    const seen = new Set<string>();
    const unique = collected.filter(item => {
        if (!item?.id) {
            return false;
        }
        const key = `${item.platform}-${item.id}`;
        if (seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });

    return shuffle(unique).slice(0, count);
}

/**
 * 读取「每日惊喜」列表（持久化缓存，无缓存才走网络）。
 *
 * 重要（2026-12-02 修复「点进详情歌就变了」）：
 * - 这里**不再自动后台洗牌**。此前只要有缓存就触发 refreshInBackground 随机重抽，
 *   落地后 bumpVersion 会让 Banner 和详情页重读缓存，导致「首页看到 A/B/C，
 *   点进详情几秒后变成 X/Y/Z」的糟糕体验。
 * - 现在读取是纯读：有缓存就原样返回，Banner 与详情页共享同一批歌、始终一致。
 * - 只有用户主动点「换一批」/ 下拉刷新才会洗牌（见 refreshSurpriseSongs）。
 *
 * - 无缓存（首次）：用 withTimeoutKeepFetching 设前台上限，超时先放行，
 *   请求仍在后台跑完并落地。
 *
 * @param count 数量
 */
export async function fetchSurpriseSongs(
    count = 30,
): Promise<IMusic.IMusicItem[]> {
    const key = cacheKey();
    const env = readEnvelope<IMusic.IMusicItem[]>(key);
    const cached = env?.data;

    // 有缓存：原样返回，绝不擅自重抽（保证任何入口看到的都是同一批）
    if (cached?.length) {
        return cached.slice(0, count);
    }

    // 无缓存（首次）：前台限时等待，后台不中断地跑完并落地
    return withTimeoutKeepFetching(
        fetchFromNetwork(count),
        8000,
        [] as IMusic.IMusicItem[],
        list => {
            if (list.length) writeDiscoverCache(key, list);
        },
    );
}

/**
 * 主动「换一批」：强制重新随机洗牌并落地缓存。
 *
 * 只在用户明确点击换一批 / 下拉刷新时调用；Banner 与详情页通过
 * writeDiscoverCache → dataVersion 同步到新的一批，保持一致。
 * 防重入：连点换一批时不并发发起多轮请求。
 */
let refreshing = false;
export async function refreshSurpriseSongs(
    count = 30,
): Promise<IMusic.IMusicItem[]> {
    if (refreshing) {
        return getBannerSongsSync(count) ?? [];
    }
    refreshing = true;
    try {
        const list = await fetchFromNetwork(count);
        if (list.length) {
            writeDiscoverCache(cacheKey(), list);
        }
        return list;
    } finally {
        refreshing = false;
    }
}

/**
 * 拉取 Banner 用的前 n 首推荐歌（同步）。
 * 优先读内存快照（启动时已预热），其次读磁盘缓存——两者都命中则首帧直接出数据。
 */
export function getBannerSongsSync(
    n = 3,
): IMusic.IMusicItem[] | null {
    const key = cacheKey();
    const cached =
        getMemoryCache<IMusic.IMusicItem[]>(key) ??
        readEnvelope<IMusic.IMusicItem[]>(key)?.data;
    return cached?.length ? cached.slice(0, n) : null;
}

/**
 * 确保有 Banner 数据：无缓存时拉取，有缓存时仅过期才后台刷新。
 */
export async function ensureBannerSongs(
    n = 3,
): Promise<IMusic.IMusicItem[]> {
    const list = await fetchSurpriseSongs(30);
    return list.slice(0, n);
}
