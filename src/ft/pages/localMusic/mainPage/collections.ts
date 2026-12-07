/**
 * 本地音乐分组（文件夹 / 专辑 / 歌手）
 *
 * 数据源仍是本地音乐库那份曲目快照，只在页面层做纯函数派生：
 * 分组键取「去除 file:// 的目录路径」/ 标签里的专辑名 / 歌手名，
 * 名称排序用本地化比较，保证中英文混排顺序稳定。
 */
import { getLocalPath } from "@ft/utils/mediaUtils";

import { uriToLocalPath } from "@/utils/media";



export type CollectionView = "folders" | "albums" | "artists";

export interface CollectionGroup {
    /** 稳定标识：目录绝对路径 / 专辑名 / 歌手名 */
    key: string;
    /** 展示名 */
    title: string;
    /** 副标题（文件夹显示完整路径，其余显示歌手） */
    subtitle?: string;
    items: IMusic.IMusicItem[];
}


/** file://x/y/z.mp3 → /x/y/z.mp3 → /x/y */
function dirOf(item: IMusic.IMusicItem): string | null {
    const raw = getLocalPath(item);
    if (!raw) {
        return null;
    }
    // core 库的本地曲目只有编码过的 file:// uri；不解码会得到带 %20 的假目录名
    const path = raw.startsWith("file://") ? uriToLocalPath(raw) : raw;
    const idx = path.lastIndexOf("/");
    return idx > 0 ? path.slice(0, idx) : null;
}

function leafOf(dir: string): string {
    const idx = dir.lastIndexOf("/");
    return idx >= 0 ? dir.slice(idx + 1) || "/" : dir;
}

function nameOf(value: string | undefined, fallback: string): string {
    const trimmed = value?.trim();
    return trimmed ? trimmed : fallback;
}

function sortByName(groups: CollectionGroup[]): CollectionGroup[] {
    return groups.sort((a, b) => a.title.localeCompare(b.title, "zh-Hans-CN"));
}


export function groupLocalMusic(
    musicList: readonly IMusic.IMusicItem[],
    view: CollectionView,
    fallbackNames: { unknownAlbum: string; unknownArtist: string; rootFolder: string },
): CollectionGroup[] {
    const map = new Map<string, CollectionGroup>();

    for (const item of musicList) {
        let key: string;
        let title: string;
        let subtitle: string | undefined;

        if (view === "folders") {
            const dir = dirOf(item);
            key = dir ?? "";
            title = dir ? leafOf(dir) : fallbackNames.rootFolder;
            subtitle = dir ?? undefined;
        } else if (view === "albums") {
            title = nameOf(item.album, fallbackNames.unknownAlbum);
            key = title;
            subtitle = nameOf(item.artist, fallbackNames.unknownArtist);
        } else {
            title = nameOf(item.artist, fallbackNames.unknownArtist);
            key = title;
            subtitle = nameOf(item.album, fallbackNames.unknownAlbum);
        }

        const group = map.get(key);
        if (group) {
            group.items.push(item);
        } else {
            map.set(key, { key, title, subtitle, items: [item] });
        }
    }

    return sortByName([...map.values()]);
}
