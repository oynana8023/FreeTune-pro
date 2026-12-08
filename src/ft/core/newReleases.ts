/**
 * 新碟速递（新专辑）数据源
 *
 * 首页横向卡片区和「全部」列表页都要同一份数据，
 * 之前两处各写了一遍「遍历插件 → getTopLists → 找标题含新碟的分组」，
 * 而且都漏了「记住数据来自哪个插件」这一步（专辑页要靠它反查插件）。
 * 这里统一成一处，两边只负责渲染。
 *
 * 专辑页还有两个坑，一并在这里收敛：
 *  - 音源给的卡片 `source` 是 `netease_album`，getAlbumInfo 只认 `netease`；
 *  - `platform` 必须是插件标识（如「夏风FreeTune」），写死成 "netease" 会查不到插件。
 */
import { trace } from "@ft/utils/log";

import PluginManager from "@/compat/pluginManager";

/** 分组标题的匹配词：各家音源叫法不同，命中任一即视为新碟分组 */
const ALBUM_GROUP_HINTS = ["新碟", "新专辑", "new album"];

export interface INewReleases {
    /** 新碟卡片（原样来自音源，仅做了 id 过滤） */
    items: IMusic.IMusicSheetItemBase[];
    /** 出数据的插件标识，专辑页跳转要用 */
    platform: string;
}

function isAlbumGroup(title: unknown): boolean {
    const text = String(title ?? "").toLowerCase();
    return ALBUM_GROUP_HINTS.some(hint => text.includes(hint.toLowerCase()));
}

/**
 * 取新碟卡片：按插件顺序试，第一个给得出数据的插件为准。
 * 音源不支持（没有该分组）时返回空数组，调用方据此隐藏整块/显示空态。
 */
export async function loadNewReleases(): Promise<INewReleases> {
    const plugins = PluginManager.getSortedPluginsWithAbility("getTopLists");
    for (const plugin of plugins) {
        try {
            const groups = await plugin.methods?.getTopLists?.();
            const group = (groups ?? []).find(g => isAlbumGroup(g?.title));
            const items = (group?.data ?? []).filter(item => item?.id);
            trace(
                `[newReleases] ${plugin.platform} albums=${items.length}`,
            );
            if (items.length) {
                return { items, platform: String(plugin.platform ?? "") };
            }
        } catch {
            // 这个音源拿不到就换下一个
        }
    }
    return { items: [], platform: "" };
}

/**
 * 专辑卡片 → 专辑页参数
 * @param item 音源给的新碟卡片
 * @param platform 出数据的插件标识（缺省回退卡片自带的 platform）
 */
export function toAlbumDetailItem(
    item: IMusic.IMusicSheetItemBase,
    platform?: string,
): Record<string, unknown> {
    const source = String(item.source ?? item.platform ?? "netease");
    return {
        ...item,
        source: source === "netease_album" ? "netease" : source,
        platform: platform ?? item.platform,
        coverImg: item.coverImg ?? item.artwork,
        artwork: item.artwork ?? item.coverImg,
        worksNum: item.worksNum,
    };
}
