/**
 * 推荐歌单标签的归一化
 *
 * 音源实现里 `getRecommendSheetTags()` 有两种真实形态（与文档描述不一致，
 * 上游文档写的是扁平的 `{data:[tag]}`，而夏风 v2.8.x 实际返回分组）：
 *
 *   A) 扁平：{ data: [{ id, source, name, title }], pinned?: [...] }
 *   B) 分组：{ data: [{ title: "QQ音乐", data: [{ id, source, name, title }] }],
 *             pinned: [{ id, source, name, title }] }
 *
 * 之前首页直接把 `data[0]` 当 tag 传给 `getRecommendSheetsByTag`，
 * 分组形态下传进去的是「一整组」，parseSheetTag 取不到分类名，
 * 结果就是「宝藏歌单」永远空。这里统一成
 *   { pinned: tag[], groups: [{ title, data: tag[] }] }
 * 让调用方只处理一种结构。
 */

export interface ISheetTag {
    id?: string;
    source?: string;
    name?: string;
    title?: string;
    [key: string]: unknown;
}

export interface ISheetTagGroup {
    title: string;
    data: ISheetTag[];
}

export interface INormalizedSheetTags {
    pinned: ISheetTag[];
    groups: ISheetTagGroup[];
    /** 扁平视图：所有标签按出现顺序摊平 */
    flat: ISheetTag[];
}

function isTag(value: unknown): value is ISheetTag {
    if (!value || typeof value !== "object") {
        return false;
    }
    const tag = value as ISheetTag;
    return !Array.isArray((tag as { data?: unknown }).data);
}

export function normalizeSheetTags(result: unknown): INormalizedSheetTags {
    const raw = (result ?? {}) as { pinned?: unknown; data?: unknown };
    const sourceList = Array.isArray(raw.data)
        ? raw.data
        : Array.isArray(result)
          ? (result as unknown[])
          : [];

    const groups: ISheetTagGroup[] = [];
    const flat: ISheetTag[] = [];

    sourceList.forEach(entry => {
        if (!entry || typeof entry !== "object") {
            return;
        }
        const maybeGroup = entry as { title?: unknown; data?: unknown };
        if (Array.isArray(maybeGroup.data)) {
            const tags = (maybeGroup.data as unknown[]).filter(isTag);
            if (tags.length) {
                groups.push({
                    title: String(maybeGroup.title ?? ""),
                    data: tags,
                });
                flat.push(...tags);
            }
            return;
        }
        if (isTag(entry)) {
            flat.push(entry);
        }
    });

    // 扁平形态没有分组，合成一个匿名分组，方便标签面板统一渲染
    if (!groups.length && flat.length) {
        groups.push({ title: "", data: flat });
    }

    const pinned = (Array.isArray(raw.pinned) ? raw.pinned : []).filter(isTag);

    return { pinned, groups, flat };
}

/** 取第一个可用标签（首页「宝藏歌单」只用它拉一页） */
export function firstSheetTag(
    normalized: INormalizedSheetTags,
): ISheetTag | undefined {
    return normalized.pinned[0] ?? normalized.flat[0];
}
