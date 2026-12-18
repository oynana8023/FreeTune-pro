/**
 * 今日精选纯函数层（无插件/网络依赖，便于单测）
 *
 * 聚合口径见 featuredSongs.ts：去重 → 洗牌 → 截断。
 */

/** 精选默认凑够数量 */
export const FEATURED_LIMIT = 30;

/** 归一化：全角/空格/大小写/常见标点差异，不影响「是不是同一首」判断 */
function normText(value?: string): string {
    return String(value ?? '')
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/[·・、,，.。!！?？'"“”‘’()（）[\]【】]/g, '');
}

/** 去重键：歌名 + 歌手（时长不参与，精选只做标题级去重） */
export function songKey(item: IMusic.IMusicItem): string {
    return `${normText(item.title)}|${normText(item.artist)}`;
}

/** 保序去重：保留每首第一次出现的位置 */
export function dedupeSongs(list: IMusic.IMusicItem[]): IMusic.IMusicItem[] {
    const seen = new Set<string>();
    const kept: IMusic.IMusicItem[] = [];
    for (const item of list) {
        if (!item || !item.title) continue;
        const key = songKey(item);
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(item);
    }
    return kept;
}

/**
 * Fisher–Yates 洗牌。
 * @param rng 可注入随机源（测试用）；缺省走 Math.random
 */
export function shuffleSongs(
    list: IMusic.IMusicItem[],
    rng: () => number = Math.random,
): IMusic.IMusicItem[] {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const ai = arr[i];
        const aj = arr[j];
        if (ai === undefined || aj === undefined) continue;
        arr[i] = aj;
        arr[j] = ai;
    }
    return arr;
}

/** 精选挑选：去重 → 洗牌 → 截断到上限 */
export function pickFeatured(
    list: IMusic.IMusicItem[],
    limit: number = FEATURED_LIMIT,
): IMusic.IMusicItem[] {
    return shuffleSongs(dedupeSongs(list)).slice(0, Math.max(0, limit));
}
