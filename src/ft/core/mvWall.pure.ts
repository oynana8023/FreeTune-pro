/**
 * MV 墙纯函数层（无插件/网络依赖，便于单测）
 *
 * 一期数据源：协议无全站 MV 列表，以榜单歌曲为种子，逐首 getMusicMVs 反查可出
 * 的 MV，平铺成墙；换一批换一批种子重新反查。二期再接官方 MV 榜/最新流。
 */

/** 去重键：来源 @ id（优先 id，其次 rawId），跨源同 id 不误判 */
export function mvKey(mv: IMv.IMvItem): string {
    return `${mv.source ?? 'local'}@${String(mv.id ?? mv.rawId ?? '')}`;
}

/** 保序去重 MV 卡片 */
export function dedupeMvs(list: IMv.IMvItem[]): IMv.IMvItem[] {
    const seen = new Set<string>();
    const kept: IMv.IMvItem[] = [];
    for (const mv of list) {
        const rawId = String(mv.id ?? mv.rawId ?? '');
        if (!mv || !rawId) continue;
        const key = mvKey(mv);
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(mv);
    }
    return kept;
}

/** 挑一批 MV：去重 → 未见过优先、见过补位 → 洗牌 → 截断到上限 */
export function pickMvBatch(
    list: IMv.IMvItem[],
    size: number,
    rng: () => number = Math.random,
    excludeKeys?: ReadonlySet<string>,
): IMv.IMvItem[] {
    const base = dedupeMvs(list);
    if (!base.length) return [];

    const shuffle = (arr: IMv.IMvItem[]): IMv.IMvItem[] => {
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
        unseen = base.filter(mv => !excludeKeys.has(mvKey(mv)));
        if (!unseen.length) unseen = base;
    }
    return shuffle(unseen).slice(0, Math.max(0, size));
}
