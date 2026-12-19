/**
 * 免费听聚合层
 *
 * 候选池与今日精选同源（各榜单聚合），在此基础上剔除付费/VIP、试听片段、
 * 需登录曲目，剩下的免费完整曲去重洗牌后凑足上限。
 *
 * 不跨插件合并列表；试听/登录字段待插件条目层补齐后自动纳入判定（见 freeSongs.pure）。
 */
import {
    loadCrossSourceCandidates,
    loadPlaylistCandidates,
} from './featuredSongs';
import { pickFeatured } from './featuredSongs.pure';
import { filterFreeSongs } from './freeSongs.pure';

/** 免费听默认条数 */
export const FREE_LIMIT = 30;

export interface IFreeSongs {
    songs: IMusic.IMusicItem[];
    platform: string;
    /** 两路候选都没拉到任何曲目（网络 / 插件异常），调用方应进入错误态重试，而非空列表 */
    failed: boolean;
}

/**
 * 拉取免费听：候选池（榜单 + 推荐歌单两路合并）→ 剔除付费/试听/需登录 → 去重洗牌截断。
 * 若两路原始候选均为空，判定为加载失败（failed=true）；候选非空但过滤后无免费曲，仍返回空歌单。
 */
export async function loadFreeSongs(
    limit: number = FREE_LIMIT,
): Promise<IFreeSongs> {
    // 榜单与歌单两路并发收集：榜单多为付费，歌单免费占比相对高，合并扩大免费候选面
    const [rank, sheet] = await Promise.all([
        loadCrossSourceCandidates(),
        loadPlaylistCandidates(),
    ]);
    const candidates = [...rank.songs, ...sheet.songs];
    const platform = [rank.platform, sheet.platform].filter(Boolean).join(',');
    const free = filterFreeSongs(candidates);
    const songs = pickFeatured(free, limit);
    return {
        songs,
        platform,
        failed: candidates.length === 0,
    };
}
