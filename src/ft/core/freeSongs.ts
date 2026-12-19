/**
 * 免费听聚合层
 *
 * 候选池与今日精选同源（各榜单聚合），在此基础上剔除付费/VIP、试听片段、
 * 需登录曲目，剩下的免费完整曲去重洗牌后凑足上限。
 *
 * 不跨插件合并列表；试听/登录字段待插件条目层补齐后自动纳入判定（见 freeSongs.pure）。
 */
import { loadCrossSourceCandidates } from './featuredSongs';
import { pickFeatured } from './featuredSongs.pure';
import { filterFreeSongs } from './freeSongs.pure';

/** 免费听默认条数 */
export const FREE_LIMIT = 30;

export interface IFreeSongs {
    songs: IMusic.IMusicItem[];
    platform: string;
}

/**
 * 拉取免费听：候选池 → 剔除付费/试听/需登录 → 去重洗牌截断。
 * 音源不支持时返回空歌单，调用方据此隐藏整块/显示空态。
 */
export async function loadFreeSongs(
    limit: number = FREE_LIMIT,
): Promise<IFreeSongs> {
    // 跨源收集候选：单音源付费/试听占比高时，过滤后不至于只剩寥寥几首
    const { songs: candidates, platform } = await loadCrossSourceCandidates();
    const free = filterFreeSongs(candidates);
    const songs = pickFeatured(free, limit);
    return { songs, platform };
}
