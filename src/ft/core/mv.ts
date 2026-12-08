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

/** 标题/歌手归一：去空白与常见分隔标点，便于严格比对 */
function normalizeName(text?: string): string {
    return String(text ?? "")
        .replace(/[\s\u3000]/g, "")
        .replace(/[（(\[【][^)）\]】]*[)）\]】]/g, "")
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
): Promise<IMv.IMvItem[]> {
    const methods = methodsOf(musicItem);
    if (!methods?.getMusicMVs) {
        return [];
    }
    const mvid = await getMvid(musicItem);
    if (mvid > 0) {
        return [mvFromMvid(musicItem, mvid)];
    }
    try {
        const res = (await methods.getMusicMVs(musicItem, page)) as
            | { data?: unknown[] }
            | null;
        return (res?.data ?? [])
            .map(raw => {
                const item = raw as Record<string, unknown>;
                if (!item?.id) return null;
                const candidate: IMv.IMvItem = {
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
                return mvMatchesSong(candidate, musicItem) ? candidate : null;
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
