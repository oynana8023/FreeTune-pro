/**
 * 曲目归属厂商（纯数据叶子：注册表 + 前缀探测，不依赖原生 / core）
 *
 * 铁律：只看 id / rawId / source 前缀，`platform` 永远不参与——
 * App normalizer 会把 platform 统一改写成插件标识，用它判来源必错。
 *
 * 外部插件兼容：第三方音源的 id 前缀五花八门（`kuwo:`、`xf_qq_song:`、`migu:`），
 * 以前这里只有内置三家 + 一个「猜不出来就当酷狗」的兜底，结果是：
 * 认不出的前缀一律被当成酷狗 → 跨源换源时把真正的酷狗候选剔出候选池、
 * 厂商熔断也记到酷狗头上。现在改成三层判定：
 *   1) 插件自己声明的 idPrefixes（安装/加载时注册进来，优先级最高）；
 *   2) 内置已知前缀表；
 *   3) 前缀本身就是厂商名（`kuwo:123` → kuwo）；认不出就不猜，返回 undefined。
 */
export interface VendorProbeItem {
    id?: string;
    rawId?: string;
    source?: string | string[];
}

/** 插件声明的「id 前缀 → 厂商」；key 已归一为小写、去尾部 `:` `_` */
const declaredPrefixes = new Map<string, string>();

/** 内置前缀表：同一个厂商在历史上有多种写法，统一收敛到厂商名 */
const BUILTIN_PREFIX: Record<string, string> = {
    qq: 'qq',
    qq_song: 'qq',
    qq_album: 'qq',
    qq_sheet: 'qq',
    qqmv: 'qq',
    qq_mv: 'qq',
    ne: 'netease',
    ne_song: 'netease',
    ne_album: 'netease',
    ne_sheet: 'netease',
    netease: 'netease',
    netease_song: 'netease',
    netease_album: 'netease',
    netease_sheet: 'netease',
    ne_artist: 'netease',
    kugou: 'kugou',
    kugou_song: 'kugou',
    kugou_album: 'kugou',
    kugou_sheet: 'kugou',
    kugou_lite: 'kugou',
    'kugou-lite': 'kugou',
    kuwo: 'kuwo',
    kuwo_song: 'kuwo',
    migu: 'migu',
    migu_song: 'migu',
    joox: 'joox',
    qianqian: 'baidu',
    baidu: 'baidu',
    spotify: 'spotify',
};

function normPrefix(value: string): string {
    return value
        .trim()
        .toLowerCase()
        .replace(/[:\-_]+$/, '');
}

/**
 * 注册插件声明的 id 前缀（整表替换；插件安装/卸载/更新后由 PluginManager 重算全量再灌进来）
 * 传空表即清空。
 */
export function setDeclaredVendorPrefixes(
    mapping: Record<string, string> | null | undefined,
): void {
    declaredPrefixes.clear();
    if (!mapping) return;
    for (const [prefix, vendor] of Object.entries(mapping)) {
        const p = normPrefix(prefix);
        const v = typeof vendor === 'string' ? vendor.trim().toLowerCase() : '';
        if (p && v) {
            declaredPrefixes.set(p, v);
        }
    }
}

export function getDeclaredVendorPrefixes(): Record<string, string> {
    return Object.fromEntries(declaredPrefixes);
}

/** 从 id 里取厂商：声明表 → 内置表 → 前缀自身；都没有返回 undefined */
export function vendorFromId(idLike?: string | null): string | undefined {
    const raw = String(idLike ?? '').trim();
    if (!raw) {
        return undefined;
    }
    const colon = raw.indexOf(':');
    const prefix = normPrefix(colon > 0 ? raw.slice(0, colon) : raw);
    if (!prefix) {
        return undefined;
    }
    const declared = declaredPrefixes.get(prefix);
    if (declared) {
        return declared;
    }
    const builtin = BUILTIN_PREFIX[prefix];
    if (builtin) {
        return builtin;
    }
    // 认不出的前缀：它本身就是厂商名（`kuwo:`）；没有冒号等分隔符则无从判断
    return colon > 0 && /^[a-z][a-z0-9_-]*$/.test(prefix) ? prefix : undefined;
}

export function vendorOfItem(
    item?: VendorProbeItem | null,
): string | undefined {
    if (!item) {
        return undefined;
    }
    // 依次看 id / rawId / source：先命中先返回，都认不出才算未知
    for (const probe of [item.id, item.rawId]) {
        const vendor = vendorFromId(probe as string | undefined);
        if (vendor) {
            return vendor;
        }
    }
    const sources = Array.isArray(item.source) ? item.source : [item.source];
    for (const source of sources) {
        const vendor = vendorFromId(source as string | undefined);
        if (vendor) {
            return vendor;
        }
    }
    return undefined;
}
