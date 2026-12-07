import { CACHE_TTL, isFresh, readEnvelope, writeCache } from "@ft/utils/queryCache";

import PluginManager from "@/compat/pluginManager";

type Plugin = ReturnType<typeof PluginManager.getByHash>;

/** 榜单封面解析结果的缓存：key 用 platform-id，热启秒出，避免重复请求榜单详情 */
const COVER_TTL = CACHE_TTL.DISCOVER;
const coverCacheKey = (item: IMusic.IMusicSheetItemBase) =>
    `discover.topListCover.${item.platform}.${item.id}`;

/** 默认/占位封面：空串，或明显的默认图 URL */
export function isPlaceholderCover(cover?: string): boolean {
    if (!cover) return true;
    const lower = cover.toLowerCase();
    return (
        lower.includes("default") ||
        lower.includes("placeholder") ||
        lower.includes("transparent") ||
        lower.includes("nopic") ||
        lower.includes("noimage")
    );
}

/** 从缓存读榜单封面（同步，秒出） */
export function getCachedTopListCover(
    item: IMusic.IMusicSheetItemBase,
): string | undefined {
    const env = readEnvelope<{ cover?: string }>(coverCacheKey(item));
    if (env?.data && isFresh(env.ts, COVER_TTL)) {
        return env.data.cover;
    }
    return undefined;
}

/**
 * 解析榜单封面：
 * 1) 榜单自身有有效 logo 直接用；
 * 2) 没有或为默认图 → 取榜单第一首歌的封面。
 * 结果写入独立缓存，避免每次冷启动都去请求榜单详情。
 */
export async function resolveTopListCover(
    plugin: Plugin,
    item: IMusic.IMusicSheetItemBase,
): Promise<string | undefined> {
    // 榜单自身封面有效
    const ownCover = item.coverImg ?? item.artwork;
    if (!isPlaceholderCover(ownCover)) {
        writeCache(coverCacheKey(item), { cover: ownCover });
        return ownCover;
    }

    // 命中缓存直接返回（含"解析过但确实没有封面"的空值）
    const env = readEnvelope<{ cover?: string; resolved?: boolean }>(
        coverCacheKey(item),
    );
    if (env?.data?.resolved && isFresh(env.ts, COVER_TTL)) {
        return env.data.cover;
    }

    // 拉取榜单详情，取第一首歌封面
    let cover: string | undefined;
    try {
        const detail = await plugin?.methods?.getTopListDetail?.(item, 1);
        const firstSong = detail?.musicList?.[0];
        const fallback = firstSong?.artwork;
        if (typeof fallback === "string" && !isPlaceholderCover(fallback)) {
            cover = fallback;
        }
    } catch {
        // 详情拉取失败则保持空，卡片显示默认占位图
    }
    writeCache(coverCacheKey(item), { cover, resolved: true });
    return cover;
}
