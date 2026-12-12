/**
 * 协议 v2 的 vendor 能力查询（App 侧只读）
 *
 * 插件在 `vendors` 里声明包内每个平台具备的能力；App 只按声明显示入口。
 * 没有声明（旧版插件 / 外部导入的 v1 包）时一律返回 undefined，调用方按"支持"处理，
 * 保证兼容：能力不确定 ≠ 不能做。
 */
import { EXTENSION_PACKAGES, VendorAbilities } from "@ft/extensions/registry";

export type VendorAbilityKey =
    | "search"
    | "play"
    | "lyric"
    | "comment"
    | "mv"
    | "rank"
    | "sheet"
    | "album"
    | "artist";

/** 与插件内 vendorOf 一致：只看 id / rawId / source，不看 platform */
export function vendorOfItem(item?: {
    id?: string;
    rawId?: string;
    source?: string | string[];
} | null): string | undefined {
    if (!item) {
        return undefined;
    }
    const sid = String(item.id || "");
    const rid = String(item.rawId || "");
    const src = Array.isArray(item.source) ? item.source.join("|") : String(item.source || "");
    const probe = `${sid}|${rid}|${src}`;
    if (/qq|QQ/.test(probe) || /^qq/.test(rid)) {
        return "qq";
    }
    if (/ne_|netease|ne:/i.test(probe) || /^ne:/.test(rid)) {
        return "netease";
    }
    return "kugou";
}

/** 已声明该平台能力的插件（优先已安装的，其次内置清单） */
function declarations(vendorId: string): VendorAbilities[] {
    const result: VendorAbilities[] = [];
    for (const pkg of EXTENSION_PACKAGES) {
        const decl = pkg.vendors?.find(v => v.id === vendorId);
        if (decl?.abilities) {
            result.push(decl.abilities);
        }
    }
    return result;
}

/** true=支持 / false=明确不支持 / undefined=未声明（按支持处理） */
export function vendorAbility(
    vendorId: string | undefined,
    key: VendorAbilityKey,
): boolean | undefined {
    if (!vendorId) {
        return undefined;
    }
    const list = declarations(vendorId);
    if (!list.length) {
        return undefined;
    }
    // 多个包声明同一平台时，任一支持即认为支持
    let seen = false;
    for (const abilities of list) {
        const value = abilities[key];
        if (value === undefined) {
            continue;
        }
        seen = true;
        if (value === 1) {
            return true;
        }
    }
    return seen ? false : undefined;
}

/** 便捷判断：只有明确声明 0 才返回 false */
export function canUseVendorAbility(
    item: { id?: string; rawId?: string; source?: string | string[] } | null | undefined,
    key: VendorAbilityKey,
): boolean {
    return vendorAbility(vendorOfItem(item), key) !== false;
}
