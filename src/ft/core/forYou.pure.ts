/**
 * 为你推荐纯函数层（无插件/网络依赖，便于单测）
 *
 * 一期策略（数据源有限，无曲风标签）：
 *  - 习惯画像：从播放统计 entries 聚合「歌手 → 累计播放次数」权重；
 *  - 候选评分：歌手命中习惯画像则加权，其余为基础分；
 *  - 听过/未听过分流：未听过的歌作为「小众宝藏」穿插位，避免全是常听；
 *  - 冷启动（无历史）：候选保持洗牌顺序，等价随机推荐。
 *
 * 二期再接：相似歌手扩样、曲风标签、收藏/踩反馈权重（见发现页重建计划）。
 */
import type { IPlayStatEntry } from './playStats';

/** 归一化：全角/空格/大小写/常见标点差异 */
function normText(value?: string): string {
    return String(value ?? '')
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/[·・、,，.。!！?？'"“”‘’()（）[\]【】]/g, '');
}

/** 听过键：platform@id（与 PlayStats.entryKey 一致） */
export function playedKey(item: IMusic.IMusicItem): string {
    return `${item.platform ?? 'local'}@${item.id}`;
}

/** 歌手权重表：归一歌手 → 累计播放次数（同歌手多次播放累加） */
export type ArtistPreference = Map<string, number>;

/** 由播放统计 entries 构建歌手画像权重 */
export function buildArtistPreference(
    entries: IPlayStatEntry[],
): ArtistPreference {
    const pref: ArtistPreference = new Map();
    for (const entry of entries ?? []) {
        const artist = normText(entry.artist);
        if (!artist) continue;
        pref.set(
            artist,
            (pref.get(artist) ?? 0) + Math.max(0, entry.playCount || 0),
        );
    }
    return pref;
}

/**
 * 候选评分：歌手命中画像返回其累计播放权重；未命中返回基础分 0。
 * 同分由调用方洗牌打散，避免榜单顺序固化。
 */
export function scoreForYou(
    song: IMusic.IMusicItem,
    pref: ArtistPreference,
): number {
    const artist = normText(song.artist);
    if (!artist) return 0;
    return pref.get(artist) ?? 0;
}

export interface ForYouOptions {
    /** 推荐条数上限 */
    limit: number;
    /** 至少穿插多少首未听过的小众曲目（不足则按实际未听过数量给） */
    freshMin?: number;
}

/**
 * 挑选为你推荐：
 *  1. 候选按听过/未听过分流；
 *  2. 每组内按习惯评分排序，同分洗牌；
 *  3. 未听过的先取 freshMin 首作为穿插，其余习惯命中的补足，截断到 limit。
 */
export function pickForYou(
    candidates: IMusic.IMusicItem[],
    playedKeys: Set<string>,
    pref: ArtistPreference,
    options: ForYouOptions,
    rng: () => number = Math.random,
): IMusic.IMusicItem[] {
    const { limit, freshMin = 0 } = options;
    if (limit <= 0 || candidates.length === 0) return [];

    const heard: IMusic.IMusicItem[] = [];
    const fresh: IMusic.IMusicItem[] = [];
    for (const song of candidates) {
        if (!song || !song.title) continue;
        if (playedKeys.has(playedKey(song))) {
            heard.push(song);
        } else {
            fresh.push(song);
        }
    }

    const sortByScore = (list: IMusic.IMusicItem[]): IMusic.IMusicItem[] => {
        const scored = list.map(song => ({
            song,
            score: scoreForYou(song, pref),
            bucket: rng(),
        }));
        scored.sort((a, b) => b.score - a.score || a.bucket - b.bucket);
        return scored.map(entry => entry.song);
    };

    const heardSorted = sortByScore(heard);
    const freshSorted = sortByScore(fresh);

    const result: IMusic.IMusicItem[] = [];
    // 先取穿插位的小众曲目
    result.push(...freshSorted.splice(0, Math.max(0, freshMin)));
    // 习惯命中的常听曲目补足
    result.push(...heardSorted);
    // 剩余未听过的继续补位（保证条数充足）
    result.push(...freshSorted);
    return result.slice(0, Math.max(0, limit));
}
