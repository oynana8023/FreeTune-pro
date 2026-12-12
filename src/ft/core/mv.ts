/**
 * MV 数据层
 *
 * 音源协议（夏风插件文档）：
 *  - getMusicMVs(musicItem, page) → { isEnd, data }，有 mvid 精确取，否则按标题+歌手搜
 *  - getVideoUrl(videoItem, quality) → { url, headers }，**链接带签名约 2 秒失效**
 * 所以这里绝不缓存播放地址，只在用户点播放的瞬间取一次。
 * 音源没有这两个方法时（老插件），所有入口都应隐藏。
 */
import { vendorAbility, vendorOfItem } from "@ft/core/vendor";

import pluginManager from "@/compat/pluginManager";

type AnyMethods = Record<string, ((...args: unknown[]) => Promise<unknown>) | undefined>;

function methodsOf(musicItem: IMusic.IMusicItem): AnyMethods | undefined {
    return pluginManager.getByMedia(musicItem)?.methods as unknown as AnyMethods | undefined;
}

function pluginByPlatform(platform?: string) {
    if (!platform) return undefined;
    return pluginManager.getSortedPlugins().find(p => p.platform === platform && p.enabled);
}

/** 其它已安装音源里能出 MV 的（跨源兜底：酷狗歌缺 MV 时用网易云，反之亦然） */
function mvCapablePlugins(excludePlatform?: string) {
    return pluginManager
        .getSortedPlugins()
        .filter(
            p =>
                p.enabled &&
                p.platform !== excludePlatform &&
                (p.methods as unknown as AnyMethods)?.getMusicMVs &&
                (p.methods as unknown as AnyMethods)?.getVideoUrl,
        );
}

/** 该歌所属音源是否支持 MV */
export function hasMvSupport(musicItem: IMusic.IMusicItem): boolean {
    // 协议 v2：插件明确声明该平台没有 MV 能力时，入口直接隐藏（如 QQ）
    if (vendorAbility(vendorOfItem(musicItem as any), "mv") === false) {
        return false;
    }
    const methods = methodsOf(musicItem);
    if (methods?.getMusicMVs && methods?.getVideoUrl) {
        return true;
    }
    const own = pluginManager.getByMedia(musicItem);
    return mvCapablePlugins(own?.platform).length > 0;
}

/** mvid 缓存：一首歌只需查一次 getMusicInfo */
const mvidCache = new Map<string, number>();
const mvidKey = (item: IMusic.IMusicItem) => `${item.platform}:${item.id}`;

/** 查这首歌的网易云 MV id；0 表示没有 MV 或查不到 */
export async function getMvid(musicItem: IMusic.IMusicItem): Promise<number> {
    const key = mvidKey(musicItem);
    const cached = mvidCache.get(key);
    if (cached !== undefined) {
        return cached;
    }
    const methods = methodsOf(musicItem);
    if (!methods?.getMusicInfo) {
        mvidCache.set(key, 0);
        return 0;
    }
    try {
        const info = (await methods.getMusicInfo(musicItem)) as
            | { mvid?: number }
            | null;
        const mvid = Number(info?.mvid ?? 0) || Number((musicItem as any).mvid ?? 0) || 0;
        // 0 也缓存没意义（音源接口经常不下发 mvid），下次调用再问一次
        if (mvid > 0) {
            mvidCache.set(key, mvid);
        }
        return mvid;
    } catch {
        return 0;
    }
}

/** 标题/歌手归一：去空白与常见分隔标点，便于严格比对 */
function normalizeName(text?: string): string {
    return String(text ?? "")
        .replace(/[\s\u3000]/g, "")
        .replace(/[（(【][^)）】]*[)）】]/g, "")
        .replace(/[·・,，、.。!！\-_/]/g, "")
        .toLowerCase();
}

/** 搜索结果里这条 MV 是否确实是这首歌（标题 + 歌手都对得上） */
function mvMatchesSong(
    mv: { title?: string; artist?: string },
    song: IMusic.IMusicItem,
): boolean {
    const mvTitle = normalizeName(mv.title);
    const songTitle = normalizeName(song.title);
    if (!mvTitle || !songTitle) {
        return false;
    }
    const titleOk =
        mvTitle === songTitle ||
        mvTitle.includes(songTitle) ||
        songTitle.includes(mvTitle);
    if (!titleOk) {
        return false;
    }
    const songArtist = normalizeName(
        String(song.artist ?? "").split(/[、,，/]/)[0],
    );
    const mvArtist = normalizeName(mv.artist);
    if (songArtist && mvArtist) {
        return mvArtist.includes(songArtist) || songArtist.includes(mvArtist);
    }
    // 搜索结果没带歌手时只信标题全等，避免「同名不同曲」串台
    return mvTitle === songTitle;
}

/**
 * 用 mvid 直接构造一条 MV 元数据。
 *
 * 为什么不走音源的 getMusicMVs：夏风插件内部取 mv/detail 时字段层级取错
 * （读了 res.data 而不是 res.data.data），有 mvid 也永远返回空；
 * 而播放地址 getVideoUrl 只认 rawId(mvid)，所以只要 mvid 在手，
 * 元数据（标题/歌手/封面）用歌曲自己的就完全对得上，不会出现「歌货不对版」。
 */
function mvFromMvid(song: IMusic.IMusicItem, mvid: number): IMv.IMvItem {
    return {
        id: `netease_mv:${mvid}`,
        source: "netease_mv",
        rawId: String(mvid),
        title: song.title ?? "",
        artist: song.artist,
        artwork: song.artwork,
        duration: song.duration,
        mvid,
        musicItem: song,
        raw: {
            id: `netease_mv:${mvid}`,
            source: "netease_mv",
            rawId: String(mvid),
            title: song.title,
            artist: song.artist,
        },
    } as IMv.IMvItem;
}

/**
 * 拉这首歌的 MV 列表（含同曲不同版本）
 *
 * 1. 能拿到 mvid → 直接用 mvid 构造（绝对对版，也是唯一能起播的路径）
 * 2. 拿不到 mvid → 用音源的标题搜索，但**严格过滤**标题+歌手；
 *    音源在搜不到时会退回整页无关结果，不过滤就会出现「点开不是我这首歌」
 */
export async function listMusicMVs(
    musicItem: IMusic.IMusicItem,
    page = 1,
    preferredPlatform?: string,
): Promise<IMv.IMvItem[]> {
    const methods = methodsOf(musicItem);
    const own = pluginManager.getByMedia(musicItem);
    if (!methods?.getMusicMVs && !mvCapablePlugins(own?.platform).length) {
        return [];
    }
    const mvid = await getMvid(musicItem);
    if (mvid > 0) {
        return [mvFromMvid(musicItem, mvid)];
    }
    const collected: IMv.IMvItem[] = [];
    const collect = (res: { data?: unknown[] } | null, platform?: string) => {
        (res?.data ?? []).forEach(raw => {
            const item = raw as Record<string, unknown>;
            if (!item?.id) return;
            const candidate = {
                id: String(item.id),
                source: item.source as string | undefined,
                rawId: item.rawId as string | number | undefined,
                title: String(item.title ?? ""),
                artist: item.artist as string | undefined,
                artwork: (item.artwork ?? item.coverImg) as string | undefined,
                duration: item.duration as number | undefined,
                playCount: item.playCount as number | undefined,
                publishTime: item.publishTime as string | undefined,
                desc: item.desc as string | undefined,
                musicItem,
                raw,
                pluginPlatform: platform,
            } as IMv.IMvItem;
            if (mvMatchesSong(candidate, musicItem)) collected.push(candidate);
        });
    };

    if (methods?.getMusicMVs) {
        try {
            collect(
                (await methods.getMusicMVs(musicItem, page)) as { data?: unknown[] } | null,
                own?.platform,
            );
        } catch {
            // 主源失败时继续走跨源兜底
        }
    }

    // 跨源兜底：用同一首歌的标题/歌手去别的音源搜 MV（酷狗 MV 覆盖面最广）
    if (!collected.length) {
        const synth = { ...musicItem } as IMusic.IMusicItem;
        for (const plugin of mvCapablePlugins(own?.platform)) {
            try {
                const res = (await (plugin.methods as unknown as AnyMethods).getMusicMVs!(synth, page)) as
                    | { data?: unknown[] }
                    | null;
                collect(res, plugin.platform);
                if (collected.length) break;
            } catch {
                // 下一个源
            }
        }
    }
    if (preferredPlatform && preferredPlatform !== "auto") {
        return collected.filter(item => (item as any).pluginPlatform === preferredPlatform);
    }
    return collected;
}

/**
 * 取播放地址 —— 必须每次现取
 * 音源返回的是带时效签名的直链（约 2 秒），预取或缓存都会 403。
 */
export async function resolveMvPlayUrl(
    mv: IMv.IMvItem,
    quality: "low" | "high" = "high",
): Promise<{ url: string; headers?: Record<string, string> }> {
    const anchor = mv.musicItem;
    const declared = (mv as any).pluginPlatform as string | undefined;
    const derived =
        declared ??
        (String(mv.source ?? "").startsWith("netease")
            ? "netease"
            : String(mv.source ?? "").startsWith("kugou")
              ? "kugou-lite"
              : undefined);
    const owner =
        pluginByPlatform(derived) ??
        (anchor ? pluginManager.getByMedia(anchor) : undefined) ??
        pluginByPlatform(derived);
    const methods = owner?.methods as unknown as AnyMethods | undefined;
    if (!methods?.getVideoUrl) {
        throw new Error("当前音源不支持 MV 播放");
    }
    const res = (await methods.getVideoUrl(mv.raw ?? mv, quality)) as
        | { url?: string; headers?: Record<string, string> }
        | null;
    if (!res?.url) {
        throw new Error("该 MV 暂时无法播放（版权受限或链接失效）");
    }
    return { url: res.url, headers: res.headers };
}
