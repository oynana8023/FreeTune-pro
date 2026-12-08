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

function methodsOf(): AnyMethods | undefined {
    const plugins = pluginManager.getSortedPluginsWithAbility("search");
    const plugin = plugins[0];
    return plugin?.methods as unknown as AnyMethods | undefined;
}

/** 找歌手条目：多个歌手名时逐个试，命中第一个就停 */
async function resolveArtistItem(names: string[]): Promise<unknown | null> {
    const methods = methodsOf();
    if (!methods?.search) {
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

    const artistItem = await resolveArtistItem(names);
    if (!artistItem) {
        return [];
    }
    const methods = methodsOf();
    if (!methods?.getArtistImages) {
        return [];
    }
    try {
        const res = (await methods.getArtistImages(artistItem, 1)) as
            | { data?: unknown[] }
            | null;
        const data = (res?.data ?? [])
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
        // 写真优先、专辑封面次之、头像最后：海报底图要的是「有氛围的人像/画面」
        const ordered = [...data].sort((a, b) => rank(a.kind) - rank(b.kind));
        imageCache.set(key, { ts: Date.now(), data: ordered });
        return ordered;
    } catch {
        return [];
    }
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
