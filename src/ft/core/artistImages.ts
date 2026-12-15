/**
 * 歌手写真：海报底图的自动来源
 *
 * 音源协议（夏风插件）：getArtistImages(artistItem, page) → { data: [...] }
 * - 需要 artistItem 带 rawId 才能拿到 1v1 写真；所以先用 search(type:"artist") 拿歌手条目
 * - kind: photo(写真) / avatar(头像) / album(专辑封面)
 * - 非网易云源只返回头像兜底，这时海报方退回歌曲封面
 *
 * 结果按「歌手名」缓存 30 分钟，换一张/再开海报不会重复打音源。
 */
import pluginManager from "@/compat/pluginManager";

type AnyMethods = Record<
    string,
    ((...args: unknown[]) => Promise<unknown>) | undefined
>;

export interface IArtistImage {
    id: string;
    url: string;
    thumbUrl?: string;
    kind: "photo" | "avatar" | "album";
    title?: string;
}

const imageCache = new Map<string, { ts: number; data: IArtistImage[] }>();
const CACHE_TTL = 30 * 60 * 1000;

interface IArtistImageSource {
    platform: string;
    methods: AnyMethods;
}

/**
 * 能取写真的插件清单（按用户拖的顺序）。
 *
 * 以前只取「排序第一的 search 插件」，于是用户装了个老插件排在第一位、它没有
 * `getArtistImages`，写真就永远是空——不是没数据，是问错人了。
 * 这里改成「按顺序收集所有**真的实现了** getArtistImages 的启用插件」，逐个试到拿到图为止。
 */
function artistImageSources(): IArtistImageSource[] {
    return pluginManager
        .getSortedPluginsWithAbility("search")
        .map(plugin => {
            const platform = String(plugin.instance?.platform ?? "");
            const methods = plugin.methods as unknown as AnyMethods | undefined;
            if (!methods || typeof methods.getArtistImages !== "function") {
                return null;
            }
            return { platform, methods };
        })
        .filter((item): item is IArtistImageSource => item !== null);
}

/** 找歌手条目：多个歌手名时逐个试，命中第一个就停（必须用同一个插件搜+取，条目才有该插件的 id） */
async function resolveArtistItem(
    names: string[],
    methods: AnyMethods,
): Promise<unknown | null> {
    if (!methods.search) {
        return null;
    }
    for (const name of names) {
        try {
            const res = (await methods.search(name, 1, "artist")) as
                | { data?: unknown[] }
                | null;
            const first = res?.data?.[0];
            if (first) return first;
        } catch {
            // 换下一个歌手名继续
        }
    }
    return null;
}

/**
 * 拉歌手写真
 * @param artist 歌曲 artist 字段（可能是「A、B」多歌手，内部会拆开逐个试）
 */
export async function getArtistImages(artist: string): Promise<IArtistImage[]> {
    const names = String(artist ?? "")
        .split(/[、,，/&]/)
        .map(item => item.trim())
        .filter(Boolean);
    if (!names.length) {
        return [];
    }
    const key = names.join("|");
    const cached = imageCache.get(key);
    if (cached && Date.now() - cached.ts < CACHE_TTL) {
        return cached.data;
    }

    const sources = artistImageSources();
    for (const source of sources) {
        const artistItem = await resolveArtistItem(names, source.methods);
        if (!artistItem) {
            continue;
        }
        let data: IArtistImage[] = [];
        try {
            const res = (await source.methods.getArtistImages!(artistItem, 1)) as
                | { data?: unknown[] }
                | null;
            data = (res?.data ?? [])
                .map(raw => {
                    const item = raw as Record<string, unknown>;
                    const url = String(item.url ?? "");
                    if (!url) return null;
                    return {
                        id: String(item.id ?? url),
                        url,
                        thumbUrl: (item.thumbUrl as string | undefined) ?? url,
                        kind: (item.kind as IArtistImage["kind"]) ?? "avatar",
                        title: item.title as string | undefined,
                    } as IArtistImage;
                })
                .filter((item): item is IArtistImage => !!item);
        } catch {
            data = [];
        }
        if (!data.length) {
            // 这个插件认了歌手却给不出图（非网易云源只回头像、或接口变更）→ 换下一个
            continue;
        }
        // 写真优先、专辑封面次之、头像最后：海报底图要的是「有氛围的人像/画面」
        const ordered = [...data].sort((a, b) => rank(a.kind) - rank(b.kind));
        imageCache.set(key, { ts: Date.now(), data: ordered });
        return ordered;
    }
    // 全部候选都没图：空结果也缓存一小会儿会掩盖「刚装好插件」的变化，这里不写缓存
    return [];
}

function rank(kind: IArtistImage["kind"]): number {
    return kind === "photo" ? 0 : kind === "album" ? 1 : 2;
}

/** 供选择页直接取缓存（不重新请求） */
export function peekArtistImages(artist: string): IArtistImage[] {
    const names = String(artist ?? "")
        .split(/[、,，/&]/)
        .map(item => item.trim())
        .filter(Boolean);
    return imageCache.get(names.join("|"))?.data ?? [];
}
