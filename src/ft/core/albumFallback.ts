/**
 * 专辑/歌单兜底数据源
 *
 * 背景：网易云的 album / search 接口近期频繁返回 -462（人机校验），
 * 音源插件的 getAlbumInfo 就直接吞掉异常返回空列表，页面只剩「出错啦」。
 * 这里在插件拿不到歌曲时，用公开聚合接口（GD Studio）按专辑名搜一次，
 * 只收「album 字段与目标专辑同名」的结果，作为只读兜底：能进专辑页、
 * 能点播（播放仍走音源插件的 getMediaSource）。
 *
 * 兜底失败一律返回空数组，不抛错、不阻塞页面。
 */

const GD_API = "https://music-api.gdstudio.xyz/api.php";

/** 统一去掉空白/符号后比较：专辑名常带标点差异（如「（Live）」） */
function normalize(text: string): string {
    return text
        .replace(/[\s\u3000]/g, "")
        .replace(/[（(][^)）]*[)）]/g, "")
        .toLowerCase();
}

interface IGdSong {
    id?: string;
    name?: string;
    artist?: string[] | string;
    album?: string;
    pic_id?: string;
}

/** 专辑封面直链（GD 的 pic 接口按 pic_id 出图，可直接当图片地址用） */
export function gdPicUrl(picId?: string, size = 300): string | undefined {
    if (!picId) return undefined;
    return `${GD_API}?types=pic&source=netease&id=${encodeURIComponent(
        picId,
    )}&size=${size}`;
}

/**
 * 按专辑名兜底取歌曲列表
 * @param albumTitle 专辑名
 * @param artist 歌手（可选，用于过滤同名专辑）
 * @param platform 音源插件标识，写进 musicItem.platform，保证播放能路由回插件
 */
export async function fetchAlbumSongsFallback(
    albumTitle: string,
    artist: string | undefined,
    platform: string | undefined,
): Promise<IMusic.IMusicItem[]> {
    const title = String(albumTitle ?? "").trim();
    if (!title) {
        return [];
    }
    const keyword = artist ? `${title} ${artist.split(/[、,，/]/)[0]}` : title;
    const url =
        `${GD_API}?types=search&source=netease&name=${encodeURIComponent(keyword)}` +
        `&count=40&pages=1`;
    // 外部接口必须带超时：卡住时专辑页会一直转圈，比空列表更难用
    const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller
        ? setTimeout(() => controller.abort(), 8000)
        : null;
    try {
        const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
        if (!res.ok) {
            return [];
        }
        const list = (await res.json()) as IGdSong[];
        if (!Array.isArray(list)) {
            return [];
        }
        const target = normalize(title);
        const wantArtist = artist
            ? normalize(String(artist).split(/[、,，/]/)[0] ?? "")
            : "";
        const seen = new Set<string>();
        const songs: IMusic.IMusicItem[] = [];
        for (const raw of list) {
            if (!raw?.id) continue;
            const albumName = normalize(String(raw.album ?? ""));
            // 只收同专辑的歌；专辑名为空时（接口偶尔缺失）按歌手兜底
            if (albumName && !albumName.includes(target) && !target.includes(albumName)) {
                continue;
            }
            const singer = Array.isArray(raw.artist)
                ? raw.artist.join("/")
                : String(raw.artist ?? "");
            if (albumName === "" && wantArtist && !normalize(singer).includes(wantArtist)) {
                continue;
            }
            if (seen.has(raw.id)) continue;
            seen.add(raw.id);
            songs.push({
                id: `netease:${raw.id}`,
                platform: platform ?? "",
                title: String(raw.name ?? ""),
                artist: singer,
                album: String(raw.album ?? title),
                artwork: gdPicUrl(raw.pic_id),
            } as IMusic.IMusicItem);
        }
        return songs;
    } catch {
        return [];
    } finally {
        if (timer) clearTimeout(timer);
    }
}
