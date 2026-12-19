/**
 * 今日精选（发现页精选歌单）聚合层
 *
 * 口径（一期）：
 *  - 遍历已接入音源，从各音乐排行榜（飙升 / 新歌 / 热歌等榜单分组）抽歌；
 *  - 遵守聚合硬规则：按插件顺序逐个尝试，第一个给得出非空歌集的插件胜出，
 *    不跨插件合并列表（id 空间不可比，混排会导致详情反查插件错位）；
 *  - 同一插件内跨多个榜单聚合，按「歌名 + 歌手」归一去重后洗牌，凑足上限；
 *  - 多音源混搭、穿插小众宝藏曲目列为二期（见发现页重建计划）。
 *
 * 超时：每个榜单详情请求独立 6s 超时，单个音源拿不到就换下一个，绝不 hang 住。
 */
import { withTimeout, mapWithConcurrency } from '@ft/utils/asyncUtils';
import { trace } from '@ft/utils/log';

import PluginManager from '@/compat/pluginManager';

import {
    dedupeSongs,
    FEATURED_LIMIT,
    pickFeatured,
    shuffleSongs,
    songKey,
} from './featuredSongs.pure';

export { dedupeSongs, FEATURED_LIMIT, pickFeatured, shuffleSongs, songKey };

/** 单个榜单详情请求超时（前台） */
const DETAIL_TIMEOUT = 6000;

export interface IFeaturedSongs {
    /** 去重洗牌后的精选歌单 */
    songs: IMusic.IMusicItem[];
    /** 出数据的插件标识（详情反查插件要用） */
    platform: string;
}

/**
 * 取单个插件各榜单的歌曲合集（不去重）。
 * 任一榜单详情失败/空则跳过该榜，不影响其余榜单。
 */
async function collectFromPlugin(
    plugin: ReturnType<
        typeof PluginManager.getSortedPluginsWithAbility
    >[number],
): Promise<IMusic.IMusicItem[]> {
    const groups = await plugin.methods?.getTopLists?.();
    const all: IMusic.IMusicItem[] = [];

    for (const group of groups ?? []) {
        const ranks = group?.data ?? [];
        for (const rank of ranks) {
            if (!rank?.id) continue;
            try {
                const result = await withTimeout(
                    Promise.resolve(
                        plugin.methods?.getTopListDetail?.(rank, 1),
                    ),
                    DETAIL_TIMEOUT,
                    null,
                );
                const musicList = result?.musicList ?? [];
                all.push(...musicList);
            } catch (error) {
                trace(
                    `[featuredSongs] ${
                        plugin.platform
                    } rank detail fail: ${String(rank.title ?? rank.id)}`,
                    error,
                    'error',
                );
            }
        }
    }
    return all;
}

/**
 * 候选池：按插件顺序试，第一个拿到非空歌集的插件胜出，返回未去重/未洗牌的合集。
 * 供今日精选与「为你推荐」复用同一收集口径，避免两处各写一遍插件遍历。
 */
export async function loadCandidateSongs(): Promise<{
    songs: IMusic.IMusicItem[];
    platform: string;
}> {
    const plugins = PluginManager.getSortedPluginsWithAbility('getTopLists');
    for (const plugin of plugins) {
        try {
            const collected = await collectFromPlugin(plugin);
            if (collected.length) {
                return {
                    songs: collected,
                    platform: String(plugin.platform ?? ''),
                };
            }
        } catch {
            // 这个音源拿不到就换下一个
        }
    }
    return { songs: [], platform: '' };
}

/**
 * 跨源候选池：遍历所有启用 getTopLists 的音源，合并各榜单歌曲（不做首源胜出）。
 * 供免费听使用：候选面越大，过滤付费/试听/登录后仍能凑足数量。
 * 条目自带 platform，详情反查按条目归属，不混排错位。
 */
export async function loadCrossSourceCandidates(): Promise<{
    songs: IMusic.IMusicItem[];
    platform: string;
}> {
    const plugins = PluginManager.getSortedPluginsWithAbility('getTopLists');
    const settled = await mapWithConcurrency(plugins, 2, async plugin => {
        try {
            return await collectFromPlugin(plugin);
        } catch {
            return [];
        }
    });
    const all = settled.flat();
    return {
        songs: all,
        platform: plugins.map(p => String(p.platform ?? '')).join(','),
    };
}

/**
 * 拉取今日精选：按插件顺序试，第一个拿到非空歌集的插件胜出。
 * 音源不支持时返回空歌单，调用方据此隐藏整块/显示空态。
 */
export async function loadFeaturedSongs(
    limit: number = FEATURED_LIMIT,
): Promise<IFeaturedSongs> {
    const { songs: collected, platform } = await loadCandidateSongs();
    const songs = pickFeatured(collected, limit);
    trace(`[featuredSongs] ${platform} songs=${songs.length}`);
    if (songs.length) {
        return { songs, platform };
    }
    return { songs: [], platform: '' };
}
