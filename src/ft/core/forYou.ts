/**
 * 为你推荐聚合层
 *
 * 候选池与今日精选同源（各榜单聚合），在此基础上按听歌习惯重排：
 *  - 历史高播放歌手的作品优先；未听过的小众曲目穿插补位；
 *  - 冷启动（无历史）退化为候选随机排序。
 *
 * 数据口径与超时沿用 featuredSongs；不跨插件合并列表。
 */
import { loadCandidateSongs } from './featuredSongs';
import { buildArtistPreference, pickForYou } from './forYou.pure';
import PlayStats from './playStats';

/** 推荐条数默认值 */
export const FOR_YOU_LIMIT = 12;
/** 未听过小众曲目穿插占比（约三分之一） */
const FRESH_RATIO = 0.3;

export interface IForYouSongs {
    songs: IMusic.IMusicItem[];
    platform: string;
}

/**
 * 拉取为你推荐：先取候选池，再按习惯画像评分排序、穿插未听过曲目。
 * 音源不支持时返回空歌单，调用方据此隐藏整块/显示空态。
 */
export async function loadForYouSongs(
    limit: number = FOR_YOU_LIMIT,
): Promise<IForYouSongs> {
    const { songs: candidates, platform } = await loadCandidateSongs();
    if (!candidates.length) {
        return { songs: [], platform: '' };
    }

    const stats = PlayStats.stats;
    const pref = buildArtistPreference(stats.entries);
    const playedKeys = new Set(stats.playedTrackKeys ?? []);
    const freshMin = Math.round(limit * FRESH_RATIO);

    const songs = pickForYou(candidates, playedKeys, pref, {
        limit,
        freshMin,
    });
    return { songs, platform };
}
