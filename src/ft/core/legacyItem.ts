/**
 * core 曲目 → legacy 本地音乐条目 的唯一转换处
 *
 * 两套库并存期的所有「core 写进 legacy」路径（导入完成镜像、启动同步镜像）都走这里，
 * 保证身份与 localPath 的写法只有一份实现，不会出现两处各自拼字段而错位。
 */
import { internalSerializeKey } from "@ft/tokens/commonConst";

import { uriToLocalPath } from "@/utils/media";


/** core 侧最小字段集（避免反向依赖 core 的完整类型，只取镜像需要的） */
export interface ICoreMusicLike {
    platform: string;
    id: string;
    title?: string;
    artist?: string;
    album?: string;
    artwork?: string;
    duration?: number;
    url?: string;
}

/**
 * 转成 legacy 条目；没有可解析的本地路径则返回 null（无法播放，不该进表）。
 * 身份保持 core 的 platform + id 不变：与 legacy 的「本地 + MD5(路径)」算法一致，
 * 因此同一首歌不会在表里出现两条。
 */
export function toLegacyItem(item: ICoreMusicLike): IMusic.IMusicItem | null {
    if (!item?.url) {
        return null;
    }
    const localPath = uriToLocalPath(item.url);
    if (!localPath) {
        return null;
    }
    return {
        platform: item.platform,
        id: item.id,
        title: item.title ?? "",
        artist: item.artist ?? "",
        album: item.album ?? "",
        artwork: item.artwork ?? "",
        duration: item.duration ?? 0,
        [internalSerializeKey]: { localPath },
    } as IMusic.IMusicItem;
}

/** 批量转换（过滤掉无法解析的），供镜像/导入一次性喂给 addMusic */
export function toLegacyItems(list: readonly ICoreMusicLike[]): IMusic.IMusicItem[] {
    const out: IMusic.IMusicItem[] = [];
    for (const item of list) {
        const legacy = toLegacyItem(item);
        if (legacy) {
            out.push(legacy);
        }
    }
    return out;
}
