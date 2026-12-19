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
}

/**
 * 拉取免费听：候选池（榜单 + 推荐歌单两路合并）→ 剔除付费/试听/需登录 → 去重洗牌截断。
 * 音源不支持时返回空歌单，调用方据此隐藏整块/显示空态。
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
    return { songs, platform };
}
