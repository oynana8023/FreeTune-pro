/**
 * 本地库双库合流（core/localMusic → legacy LocalMusicSheet）
 *
 * 1.0.4.0 里「本地音乐」有两套库：
 * - `core/localMusic`：真正的扫描引擎（增量扫描、集合派生、封面懒取、权限处理），
 *   下载成品和扫描结果都落在这里；
 * - `ft/core/localMusicSheet`：1.0.3.x 的存储，页面/面板/编辑器/播放解析都读它。
 *
 * 之前只有「下载完成」单向镜像进 legacy，扫描出来的歌在本地音乐页看不到——
 * 这是两套库并存期最大的功能缺口。本模块把 core 的曲目全量镜像进 legacy：
 *
 * - 身份完全对得上：core 的本地曲目是 `platform='本地'` + `id=MD5(绝对路径)`，
 *   与 legacy `importLocal` 的算法一致，所以同一首歌不会重复入表；
 * - 只增不删：删文件仍走本地音乐页统一的 legacy 删除流程，避免两侧各删一次盘；
 * - 批量写一次存储：`addMusic` 内部去重后一次 `setStorage`，不会因为 N 首歌触发 N 次 IO。
 */
import { toLegacyItem } from "@ft/core/legacyItem";
import LocalMusicSheet from "@ft/core/localMusicSheet";
import { useMemo } from "react";

import { localMusic } from "@/core/localMusic";
import { useLocalMusicList } from "@/core/localMusic/hooks";

/** 每次 getMusicList() 都返回新数组，用数组引用做键缓存索引，避免逐项渲染时反复建 Set */
const indexCache = new WeakMap<readonly unknown[], Set<string>>();

const identityOf = (item: ICommon.IMediaBase | null | undefined) =>
    `${item?.platform ?? ""}@${item?.id ?? ""}`;

/**
 * 这首是否已在「本地库」里——以 core 为准。
 *
 * 原来查 legacy 表：那份副本已不再是权威，继续拿它判断会出现「引擎里有、标签不显示」的错位。
 * core 没快照时才回落到 legacy，保证首次安装（还没扫过）时不误判。
 */
export function isInLocalLibrary(item: ICommon.IMediaBase | null | undefined): boolean {
    if (!item) {
        return false;
    }
    const list = localMusic.getMusicList() as unknown as readonly unknown[];
    if (!list?.length) {
        return !!LocalMusicSheet.isLocalMusic(item as any);
    }
    let index = indexCache.get(list);
    if (!index) {
        index = new Set(
            (list as unknown as ICommon.IMediaBase[]).map(identityOf),
        );
        indexCache.set(list, index);
    }
    return index.has(identityOf(item));
}


/**
 * 把 core 库里 legacy 还没有的曲目补进去。
 * @returns 本次新增条数（0 表示两边已经一致，调用方可据此跳过 UI 刷新）
 */
export function mirrorCoreLibrary(items: readonly Parameters<typeof toLegacyItem>[0][]): number {
    if (!items?.length) {
        return 0;
    }
    const missing: IMusic.IMusicItem[] = [];
    for (const item of items) {
        if (LocalMusicSheet.isLocalMusic(item as any)) {
            continue;
        }
        const legacy = toLegacyItem(item);
        if (legacy) {
            missing.push(legacy);
        }
    }
    if (!missing.length) {
        return 0;
    }
    LocalMusicSheet.addMusic(missing);
    return missing.length;
}

/**
 * 本地音乐页/合集详情的数据源：优先 core（扫描引擎，含封面与集合能力），
 * core 还没有快照（首次安装未扫描）时回落到 legacy 表，避免出现空页。
 *
 * 为什么可以直接把 core 曲目交给播放链路：本地曲目带着 `url=file://…`，
 * `getLocalPath()` 对 file:// 直接返回，队列与播放器无需再认 localPath。
 */
export function useLocalLibraryList(): IMusic.IMusicItem[] {
    const coreLibrary = useLocalMusicList() as unknown as IMusic.IMusicItem[];
    const legacyLibrary = LocalMusicSheet.useMusicList();
    return useMemo(
        () =>
            coreLibrary.length ? coreLibrary : legacyLibrary,
        [coreLibrary, legacyLibrary],
    );
}
