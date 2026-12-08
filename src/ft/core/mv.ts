/**
 * MV 数据层
 *
 * 音源协议（夏风插件文档）：
 *  - getMusicMVs(musicItem, page) → { isEnd, data }，有 mvid 精确取，否则按标题+歌手搜
 *  - getVideoUrl(videoItem, quality) → { url, headers }，**链接带签名约 2 秒失效**
 * 所以这里绝不缓存播放地址，只在用户点播放的瞬间取一次。
 * 音源没有这两个方法时（老插件），所有入口都应隐藏。
 */
import pluginManager from "@/compat/pluginManager";

type AnyMethods = Record<string, ((...args: unknown[]) => Promise<unknown>) | undefined>;

function methodsOf(musicItem: IMusic.IMusicItem): AnyMethods | undefined {
    return pluginManager.getByMedia(musicItem)?.methods as unknown as AnyMethods | undefined;
}

/** 该歌所属音源是否支持 MV */
export function hasMvSupport(musicItem: IMusic.IMusicItem): boolean {
    const methods = methodsOf(musicItem);
    return !!(methods?.getMusicMVs && methods?.getVideoUrl);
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

/** 拉这首歌的 MV 列表（含同曲不同版本） */
export async function listMusicMVs(
    musicItem: IMusic.IMusicItem,
    page = 1,
): Promise<IMv.IMvItem[]> {
    const methods = methodsOf(musicItem);
    if (!methods?.getMusicMVs) {
        return [];
    }
    try {
        const res = (await methods.getMusicMVs(musicItem, page)) as
            | { data?: unknown[] }
            | null;
        return (res?.data ?? [])
            .map(raw => {
                const item = raw as Record<string, unknown>;
                if (!item?.id) return null;
                return {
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
                } as IMv.IMvItem;
            })
            .filter((item): item is IMv.IMvItem => !!item);
    } catch {
        return [];
    }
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
    const methods = anchor ? methodsOf(anchor) : undefined;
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
