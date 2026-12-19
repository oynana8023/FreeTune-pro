/**
 * 歌手墙纯函数层（无插件/网络依赖，便于单测）
 *
 * 一期数据源：协议无歌手榜/分类列表，先走「关键词池轮换」——内置一批热门歌手/
 * 组合名作为搜索种子，search(type=artist) 取回歌手卡片平铺；换一批取下一片关键词。
 * 二期再接上游歌手榜/热门最新流；性别 / 团体分类已取消，地区标签随上游下发。
 */

/** 歌手搜索种子池（个人歌手与组合名）；仅作关键词，不编造歌手画像 */
export const ARTIST_KEYWORDS: string[] = [
    // 华语流行
    '周杰伦',
    '林俊杰',
    '陈奕迅',
    '薛之谦',
    '邓紫棋',
    '李荣浩',
    '张学友',
    '王菲',
    '孙燕姿',
    '蔡依林',
    // 港台 / 粤语
    'Beyond',
    'Twins',
    '杨千嬅',
    '张敬轩',
    '五月天',
    'S.H.E',
    // 团体组合
    'TFBOYS',
    '时代少年团',
    '少女时代',
    'BLACKPINK',
    '防弹少年团',
    // 日韩 / 欧美
    '滨崎步',
    '泰妍',
    'Taylor Swift',
    'Ariana Grande',
    'Ed Sheeran',
];

/** 按批次取关键词切片（轮换循环，池用尽后从头再来） */
export function batchKeywords(batch: number, size: number): string[] {
    if (size <= 0 || ARTIST_KEYWORDS.length === 0) return [];
    const start =
        (((batch * size) % ARTIST_KEYWORDS.length) + ARTIST_KEYWORDS.length) %
        ARTIST_KEYWORDS.length;
    const out: string[] = [];
    for (let i = 0; i < size; i += 1) {
        const keyword = ARTIST_KEYWORDS[(start + i) % ARTIST_KEYWORDS.length];
        if (keyword !== undefined) out.push(keyword);
    }
    return out;
}

/** 去重键：platform@id */
export function artistKey(artist: IArtist.IArtistItemBase): string {
    return `${artist.platform ?? 'local'}@${artist.id}`;
}

/**
 * 字段归一兜底：音源条目歌手名/头像字段可能错位或留空。
 * 依次从 name / title / artist / nickname 补名字，从 avatar / artwork 补头像；
 * 归一后名字仍为空的条目视为无效（无识别价值），上层丢弃避免占位墙。
 */
export function normalizeArtist(
    raw: Partial<IArtist.IArtistItemBase>,
): IArtist.IArtistItemBase | null {
    const src = (raw ?? {}) as Record<string, unknown>;
    const pick = (...keys: string[]): string => {
        for (const key of keys) {
            const v = src[key];
            if (typeof v === 'string' && v.trim()) return v.trim();
        }
        return '';
    };
    const name = pick('name', 'title', 'artist', 'nickname');
    if (!name) return null;
    const avatar = pick('avatar', 'artwork', 'picUrl', 'img1v1Url');
    return {
        id: String(src.id ?? ''),
        platform: String(src.platform ?? 'local'),
        name,
        avatar,
        worksNum: Number(src.worksNum ?? 0),
        fans: Number(src.fans ?? 0) || undefined,
        description: pick('description'),
        region: src.region ? String(src.region) : undefined,
        sourceHash: src.sourceHash ? String(src.sourceHash) : undefined,
        title: name,
        artist: name,
        artwork: avatar,
    } as IArtist.IArtistItemBase;
}

/** 保序去重歌手卡片 */
export function dedupeArtists(
    list: IArtist.IArtistItemBase[],
): IArtist.IArtistItemBase[] {
    const seen = new Set<string>();
    const kept: IArtist.IArtistItemBase[] = [];
    for (const artist of list) {
        if (!artist || !artist.id) continue;
        const key = artistKey(artist);
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(artist);
    }
    return kept;
}

/** 挑一批歌手：去重 → 未见过优先、见过补位 → 洗牌 → 截断到上限 */
export function pickArtistBatch(
    list: IArtist.IArtistItemBase[],
    size: number,
    rng: () => number = Math.random,
    excludeKeys?: ReadonlySet<string>,
): IArtist.IArtistItemBase[] {
    const base = dedupeArtists(list);
    if (!base.length) return [];

    const shuffle = (
        arr: IArtist.IArtistItemBase[],
    ): IArtist.IArtistItemBase[] => {
        const out = [...arr];
        for (let i = out.length - 1; i > 0; i -= 1) {
            const j = Math.floor(rng() * (i + 1));
            const ai = out[i];
            const aj = out[j];
            if (ai === undefined || aj === undefined) continue;
            out[i] = aj;
            out[j] = ai;
        }
        return out;
    };

    // 已展示的优先排除；未见过的优先展示，候选全见过（池用尽）才回退全量防空墙
    let unseen = base;
    if (excludeKeys && excludeKeys.size) {
        unseen = base.filter(a => !excludeKeys.has(artistKey(a)));
        if (!unseen.length) unseen = base;
    }
    return shuffle(unseen).slice(0, Math.max(0, size));
}
