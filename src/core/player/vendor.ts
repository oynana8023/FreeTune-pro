/**
 * 曲目归属厂商（core 侧唯一实现）
 *
 * 铁律：只看 id / rawId / source 前缀，`platform` 永远不参与——
 * App normalizer 会把 platform 统一改写成插件标识，用它判来源必错。
 */
export interface VendorProbeItem {
    id?: string;
    rawId?: string;
    source?: string | string[];
}

export function vendorOfItem(item?: VendorProbeItem | null): string | undefined {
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
