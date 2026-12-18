/**
 * 免费听过滤纯函数层（无插件/网络依赖，便于单测）
 *
 * 判定口径（对齐桌面版 `payType !== 1`，并纳入试听/登录剔除）：
 *  - payType === 1：付费 / VIP，剔除；
 *  - trial === true：30 秒试听片段（非完整源），剔除；
 *  - loginRequired === true：必须登录才能听完整曲，剔除；
 *  - 其余（含字段缺省/未知）：保留为免费候选。
 *
 * 说明：trial / loginRequired 当前由插件条目层下发，一期多数音源尚未回填，
 * 缺省按 false 处理、不误伤；插件补齐后无需改动本判定。
 */

/** 单首是否可免费听完整曲 */
export function isFreeSong(song: IMusic.IMusicItem): boolean {
    if (!song || !song.title) return false;
    if (song.payType === 1) return false;
    if (song.trial === true) return false;
    if (song.loginRequired === true) return false;
    return true;
}

/** 保序过滤：只保留可免费听的曲目 */
export function filterFreeSongs(
    list: IMusic.IMusicItem[],
): IMusic.IMusicItem[] {
    const kept: IMusic.IMusicItem[] = [];
    for (const song of list) {
        if (isFreeSong(song)) kept.push(song);
    }
    return kept;
}
