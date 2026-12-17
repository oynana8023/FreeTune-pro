/**
 * FreeTune 表层兼容层：musicSheet（收藏 / 自建歌单）
 *
 * 旧模型：`sheetId` 一维标识 + `musicSheet` 数组存在 appConfig 里，自己管排序、备份。
 * 上游模型：Playlist 独立存储（favorite + user 两类），自带迁移、排序、封面、去重。
 * 这里做 id/title 层翻译，业务存储全部交给上游，避免双写。
 */
import { getDefaultStore } from 'jotai';
import { useEffect, useMemo } from 'react';

import {
    playlist,
    useIsFavorite,
    useIsPlaylistStarred,
    useLoadedPlaylistDetail,
    useLocalPlaylists,
    useStarredPlaylists,
    loadedDetailsAtom,
    FAVORITE_PLAYLIST_ID,
    PlaylistMusicSortMode,
} from '@/core/playlist';

import type { LocalPlaylist } from '@/core/playlist';
import type { MusicItem } from '@/types';

/** 旧版备份文件的歌单快照结构（ResumeMode 与旧 constants 中的字符串枚举同值） */
export type ResumeMode = 'append' | 'overwrite' | 'overwrite-default';

export interface MusicSheetSnapshot {
    id?: string;
    title: string;
    musicList?: readonly MusicItem[];
}

/** 旧 SheetType → 上游 kind */
function isFavoriteSheet(sheetId: string): boolean {
    return sheetId === 'favorite' || sheetId === FAVORITE_PLAYLIST_ID;
}

/** 旧代码里"我喜欢"这个默认歌单是硬编码存在的 */
const DEFAULT_SHEET = {
    id: 'favorite',
    platform: 'local',
    title: '我喜欢',
    worksNum: 0,
};

const musicSheetCompat = {
    /** 旧 API：固定存在的默认歌单（我喜欢） */
    defaultSheet: DEFAULT_SHEET,

    async setup(): Promise<void> {
        await playlist.setup();
    },

    /** 旧 API：同步判断歌单是否存在 */
    has(sheetId: string): boolean {
        return (
            isFavoriteSheet(sheetId) ||
            !!playlist.getLocalPlaylists().find(s => s.id === sheetId)
        );
    },

    // —— 歌单读取 ——
    getAllSheets(): readonly LocalPlaylist[] {
        return playlist.getLocalPlaylists();
    },

    getSheetById(sheetId: string): LocalPlaylist | undefined {
        return playlist.getLocalPlaylists().find(s => s.id === sheetId);
    },

    /** 旧：按 id 直接取排序后的曲目。上游曲目顺序已持久化在 detail.musicList */
    async getSortedMusicListBySheetId(
        sheetId: string,
    ): Promise<readonly MusicItem[]> {
        const detail = await playlist.loadLocalPlaylist(sheetId);
        return detail?.musicList ?? [];
    },

    async loadSheet(sheetId: string) {
        return playlist.loadLocalPlaylist(sheetId);
    },

    // —— 歌单写 ——
    async addSheet(title: string): Promise<string> {
        return playlist.createLocalPlaylist({ title });
    },

    async removeSheet(sheetId: string): Promise<void> {
        await playlist.removeLocalPlaylists([sheetId]);
    },

    /**
     * 旧 API：更新歌单标题/描述/封面。
     * 上游把封面单独拆成 setLocalPlaylistArtwork，这里按旧字段名（coverImg）桥接。
     */
    async updateMusicSheetBase(
        sheetId: string,
        patch: {
            title?: string;
            description?: string | null;
            coverImg?: string | null;
            artwork?: string | null;
        },
    ) {
        const { coverImg, artwork, ...rest } = patch;
        if (rest.title !== undefined || rest.description !== undefined) {
            await playlist.updateLocalPlaylist(sheetId, rest);
        }
        const nextArtwork = artwork ?? coverImg;
        if (nextArtwork !== undefined) {
            await playlist.setLocalPlaylistArtwork(
                sheetId,
                nextArtwork ?? null,
            );
        }
    },

    /** 旧签名收 SortType（'None' / 'title' / 'artist' / 'album' / 'time' / 'time-rev'） */
    async setSortType(
        sheetId: string,
        sortMode: PlaylistMusicSortMode | string,
    ): Promise<void> {
        await playlist.setLocalPlaylistMusicSortMode(
            sheetId,
            mapLegacySortType(sortMode),
        );
    },

    /** 旧 API：读歌单元信息（目前只用到 sort） */
    getSheetMeta(sheetId: string, key: 'sort' | string): string | undefined {
        if (key !== 'sort') return undefined;
        const detail = getDefaultStore().get(loadedDetailsAtom).get(sheetId);
        return detail ? mapSortModeToLegacy(detail.sortMode) : undefined;
    },

    /** 旧 API：按给定顺序手动重排歌单曲目 */
    async manualSort(sheetId: string, items: MusicItem[]): Promise<void> {
        await playlist.setLocalPlaylistMusic(sheetId, items, {
            markManualOrder: true,
        });
    },

    // —— 歌单内曲目 ——
    async addMusic(sheetId: string, items: MusicItem | MusicItem[]) {
        return playlist.addMusicToLocalPlaylist(sheetId, items);
    },

    async removeMusic(sheetId: string, items: MusicItem | MusicItem[]) {
        return playlist.removeMusicFromLocalPlaylist(sheetId, items);
    },

    /** 旧接口按下标删；上游按曲目身份删，先取快照再逐个移除 */
    async removeMusicByIndex(
        sheetId: string,
        indices: number | number[],
    ): Promise<void> {
        const detail = await playlist.loadLocalPlaylist(sheetId);
        if (!detail) return;
        const idx = Array.isArray(indices) ? indices : [indices];
        const targets: MusicItem[] = [];
        for (const i of idx) {
            const item = detail.musicList[i];
            if (item) targets.push(item);
        }
        if (targets.length)
            await playlist.removeMusicFromLocalPlaylist(sheetId, targets);
    },

    async clearSheet(sheetId: string): Promise<number> {
        return playlist.clearLocalPlaylistMusic(sheetId);
    },

    // —— 收藏 ——
    isFavorite(item: MusicItem): boolean {
        return playlist.isFavorite(item);
    },

    async toggleFavorite(item: MusicItem): Promise<boolean> {
        return playlist.toggleFavorite(item);
    },

    getFavoriteMusic(): readonly MusicItem[] {
        return playlist.getFavoriteMusic();
    },

    /** 旧 API：收藏远程歌单 */
    async starMusicSheet(sheet: {
        platform: string;
        id: string;
        title?: string;
        coverImg?: string;
        artwork?: string;
    }) {
        return playlist.starPlaylist({
            platform: sheet.platform,
            id: sheet.id,
            title: sheet.title ?? '',
            artwork: sheet.coverImg ?? sheet.artwork,
        } as any);
    },

    /** 旧 API：取消收藏远程歌单 */
    async unstarMusicSheet(sheet: { platform: string; id: string }) {
        return playlist.unstarPlaylist({
            platform: sheet.platform,
            id: sheet.id,
        });
    },

    // —— 备份（旧 backupSheets / resumeSheets 的等价物）——
    /** 旧 backupSheets：上游数据本身持久化，导出快照供设置页展示/迁移 */
    async backupSheets() {
        const sheets = playlist.getLocalPlaylists();
        const details = await Promise.all(
            sheets.map(s => playlist.loadLocalPlaylist(s.id)),
        );
        return details.filter(Boolean);
    },

    /**
     * 旧 resumeSheets：导入备份文件时恢复歌单。
     * 旧版语义（ResumeMode）三种：append 全部新建、overwrite 同名合并、overwrite-default 全部新建；
     * 任何模式下备份内的默认收藏歌单都并入当前收藏。上游没有「恢复模式」概念，这里按其能力重放。
     */
    async resumeSheets(
        snapshots: readonly MusicSheetSnapshot[],
        resumeMode: ResumeMode = 'overwrite',
    ) {
        const list = snapshots.map(it => ({ ...it }));
        const createAndFill = async (snap: MusicSheetSnapshot) => {
            const id = await playlist.createLocalPlaylist({
                title: snap.title,
            });
            if (snap.musicList?.length) {
                await playlist.addMusicToLocalPlaylist(
                    id,
                    snap.musicList as any,
                );
            }
            return id;
        };

        if (resumeMode === 'append') {
            // 逆序恢复，最新创建的在最上方
            for (let i = list.length - 1; i >= 0; --i) {
                const snap = list[i];
                if (snap) await createAndFill(snap);
            }
            return;
        }

        // 1. 分离备份里的默认收藏歌单
        const favIndex = list.findIndex(it => it.id === 'favorite');
        const exportedFav =
            favIndex !== -1 ? list.splice(favIndex, 1)[0] : undefined;

        // 2. 收藏歌单合并（已收藏的跳过）
        for (const item of exportedFav?.musicList ?? []) {
            if (!playlist.isFavorite(item as any)) {
                await playlist.toggleFavorite(item as any);
            }
        }

        // 3. 其他歌单
        if (resumeMode === 'overwrite-default') {
            for (let i = list.length - 1; i >= 0; --i) {
                const snap = list[i];
                if (snap) await createAndFill(snap);
            }
            return;
        }
        // 合并同名歌单
        const existsMap = new Map<string, string>();
        for (const sheet of playlist.getLocalPlaylists()) {
            existsMap.set(sheet.title, sheet.id);
        }
        for (let i = list.length - 1; i >= 0; --i) {
            const snap = list[i];
            if (!snap) continue;
            const existingId = existsMap.get(snap.title);
            if (!existingId) {
                const id = await createAndFill(snap);
                existsMap.set(snap.title, id);
            } else if (snap.musicList?.length) {
                await playlist.addMusicToLocalPlaylist(
                    existingId,
                    snap.musicList as any,
                );
            }
        }
    },
};

/** 旧 hook：订阅「全部歌单」列表（favorite 恒在首位） */
export function useSheetsBase() {
    const localPlaylists = useLocalPlaylists();
    return useMemo(
        () =>
            localPlaylists.map(sheet => ({
                id: sheet.id,
                platform: sheet.platform,
                title: sheet.title,
                worksNum: sheet.musicCount,
                artwork: sheet.artwork,
                coverImg: sheet.artwork,
                description: sheet.description,
            })),
        [localPlaylists],
    );
}

/** 旧 hook：曲目是否在「我喜欢」里（参数是旧 IMusicItem 或任何带 platform/id 的媒体） */
export function useFavorite(
    item?: { platform?: string; id?: string } | null,
): boolean {
    const ref = useMemo(
        () =>
            item?.platform && item?.id
                ? { platform: item.platform, id: item.id }
                : { platform: '', id: '' },
        [item?.platform, item?.id],
    );
    return useIsFavorite(ref);
}

/** 旧 hook：收藏的远程歌单列表（映射成旧 IMusicSheetItem 形状） */
export function useStarredSheets(): IMusic.IMusicSheetItemBase[] {
    const starred = useStarredPlaylists();
    return useMemo(
        () =>
            starred.map(sheet => ({
                // 旧类型里 id / platform 必填：收藏歌单一定有这两个字段，缺省时给空串兜底
                id: (sheet as unknown as { id?: string }).id ?? '',
                platform:
                    (sheet as unknown as { platform?: string }).platform ?? '',
                title: (sheet as unknown as { title?: string }).title,
                artwork: (sheet as unknown as { artwork?: string }).artwork,
                coverImg:
                    (sheet as unknown as { artwork?: string }).artwork ??
                    (sheet as unknown as { coverImg?: string }).coverImg,
                worksNum:
                    (sheet as unknown as { musicCount?: number }).musicCount ??
                    (sheet as unknown as { worksNum?: number }).worksNum,
                description: (sheet as unknown as { description?: string })
                    .description,
                artist: (sheet as unknown as { artist?: string }).artist,
            })) as IMusic.IMusicSheetItemBase[],
        [starred],
    );
}

/** 旧 hook：按 id 取单个歌单（本地歌单优先，其次收藏的远程歌单；本地歌单带 musicList） */
export function useSheetItem(id?: string | null) {
    const localPlaylists = useLocalPlaylists();
    const starred = useStarredPlaylists();
    const detail = useLoadedPlaylistDetail(id ?? '');
    // 详情按需装载：列表只带摘要，曲目要单独 load 后才有
    useEffect(() => {
        if (id && !detail) {
            void musicSheetCompat.loadSheet(id).catch(() => undefined);
        }
    }, [id, detail]);
    return useMemo(() => {
        if (!id) return undefined;
        const local = localPlaylists.find(sheet => sheet.id === id);
        if (local) {
            return {
                id: local.id,
                platform: local.platform,
                title: local.title,
                worksNum: local.musicCount,
                artwork: local.artwork,
                coverImg: local.artwork,
                description: local.description,
                sortMode: detail
                    ? mapSortModeToLegacy(detail.sortMode)
                    : undefined,
                // 旧类型 musicList 必填；未装载时给空数组，列表组件自己会走加载态
                musicList: (detail?.musicList ??
                    []) as unknown as IMusic.IMusicItem[],
            } satisfies IMusic.IMusicSheetItem & { sortMode?: string };
        }
        const remote = (
            starred as unknown as ReadonlyArray<Record<string, unknown>>
        ).find(sheet => sheet.id === id);
        if (!remote) return undefined;
        return {
            id: remote.id as string,
            platform: remote.platform as string,
            title: remote.title as string,
            artwork: (remote.artwork ?? remote.coverImg) as string | undefined,
            coverImg: (remote.coverImg ?? remote.artwork) as string | undefined,
            worksNum: (remote.musicCount ?? remote.worksNum) as
                | number
                | undefined,
            description: remote.description as string | undefined,
            artist: remote.artist as string | undefined,
            musicList: (remote.musicList ??
                []) as unknown as IMusic.IMusicItem[],
        } satisfies IMusic.IMusicSheetItem;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, [id, localPlaylists, starred]);
}

/** 旧 hook：远程歌单是否已收藏（Starred） */
export function useSheetIsStarred(
    sheet?: { platform?: string; id?: string } | null,
): boolean {
    const ref = useMemo(
        () =>
            sheet?.platform && sheet?.id
                ? { platform: sheet.platform, id: sheet.id }
                : { platform: '', id: '' },
        [sheet?.platform, sheet?.id],
    );
    return useIsPlaylistStarred(ref);
}

export default musicSheetCompat;

/** 旧 SortType → 上游 PlaylistMusicSortMode */
function mapLegacySortType(mode: string): PlaylistMusicSortMode {
    switch (mode) {
        case 'title':
            return PlaylistMusicSortMode.Title;
        case 'artist':
            return PlaylistMusicSortMode.Artist;
        case 'album':
            return PlaylistMusicSortMode.Album;
        case 'time':
            return PlaylistMusicSortMode.AddedAtDesc;
        case 'time-rev':
            return PlaylistMusicSortMode.AddedAt;
        default:
            return PlaylistMusicSortMode.Manual;
    }
}

/** 上游 PlaylistMusicSortMode → 旧 SortType 字符串 */
function mapSortModeToLegacy(mode: PlaylistMusicSortMode): string {
    switch (mode) {
        case PlaylistMusicSortMode.Title:
            return 'title';
        case PlaylistMusicSortMode.TitleDesc:
            return 'title-desc';
        case PlaylistMusicSortMode.Artist:
            return 'artist';
        case PlaylistMusicSortMode.ArtistDesc:
            return 'artist-desc';
        case PlaylistMusicSortMode.Album:
            return 'album';
        case PlaylistMusicSortMode.AlbumDesc:
            return 'album-desc';
        case PlaylistMusicSortMode.AddedAtDesc:
            return 'time';
        case PlaylistMusicSortMode.AddedAt:
            return 'time-rev';
        default:
            return 'None';
    }
}
