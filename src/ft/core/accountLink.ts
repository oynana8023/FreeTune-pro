/**
 * 账号 ↔ 插件 的登录态绑定
 *
 * 原则（用户口径）：
 *   1. 登录页之所以出现，是因为**某个插件**声明了登录能力并要求凭据；
 *      所以登录拿到的 token 首先也只回写给这个插件。
 *   2. 同一台机上可能装着同平台的多个插件（如 kugou-lite 与 kg-lite）。
 *      要不要把这份登录态也给另一个，由用户**手动勾选**，不做「同族全推」。
 *   3. 绝不跨平台推：酷狗的 token 永远不会写到网易云/QQ 的插件变量里。
 *
 * 因此这里的默认是「只给自己」；用户勾选后才扩大到被勾选的那些。
 */
import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';

import PluginManager from '@/compat/pluginManager';

const store = getOrCreateMMKV('account-link');
const KEY_PREFIX = 'linked.';

/** 判定平台家族用的别名：写法不同但确实同一个音源 */
const FAMILY_ALIASES: Record<string, string> = {
    'kugou-lite': 'kugou',
    'kg-lite': 'kugou',
    'xf-netease': 'netease',
    'xf-qq': 'qq',
    'xf-kuwo': 'kuwo',
    'xf-migu': 'migu',
};

/**
 * 平台 → 音源家族键。
 * 先查别名表；再按「名字里带厂商词」兜底；最后退化为前缀段，保证至少不会把不同厂商混在一起。
 */
export function loginFamily(platform: string): string {
    const name = String(platform ?? '').toLowerCase();
    if (FAMILY_ALIASES[name]) {
        return FAMILY_ALIASES[name];
    }
    if (/kugou|^kg-/.test(name)) {
        return 'kugou';
    }
    if (/netease|^ne-/.test(name)) {
        return 'netease';
    }
    if (/^qq|tencent/.test(name)) {
        return 'qq';
    }
    if (/kuwo/.test(name)) {
        return 'kuwo';
    }
    if (/migu/.test(name)) {
        return 'migu';
    }
    return name.split('-')[0] || name;
}

export interface LinkCandidate {
    platform: string;
    name: string;
    enabled: boolean;
    /** 自己就能扫码登录（否则只是能收凭据） */
    supportsLogin: boolean;
}

function declaredVariables(platform: string): Array<{ key?: string }> {
    const plugin = PluginManager.getByPlatform(platform);
    const vars = (plugin?.instance as { userVariables?: unknown } | undefined)
        ?.userVariables;
    return Array.isArray(vars) ? (vars as Array<{ key?: string }>) : [];
}

/** 插件是否声明了「凭据类」变量：声明了才值得收登录态 */
export function declaresCredential(platform: string): boolean {
    return declaredVariables(platform).some(item =>
        /cookie|sessdata|token|auth|ticket|csrf/i.test(String(item?.key ?? '')),
    );
}

/** 同家族里可以接收这份登录态的候选插件（不含自己） */
export function linkCandidates(platform: string): LinkCandidate[] {
    const family = loginFamily(platform);
    const out: LinkCandidate[] = [];
    for (const item of PluginManager.getSortedPlugins()) {
        const other = item.instance.platform;
        if (!other || other === platform) {
            continue;
        }
        if (loginFamily(other) !== family) {
            continue;
        }
        const supported = item.instance.supportedMethods;
        out.push({
            platform: other,
            name: item.instance.name || other,
            enabled: item.enabled !== false,
            supportsLogin: Boolean(
                supported?.has('loginQrCreate' as never) &&
                    supported?.has('loginQrPoll' as never),
            ),
        });
    }
    return out;
}

/** 用户手动绑定的平台列表；undefined = 从没设置过（默认只给自己） */
export function getLinkedPlatforms(platform: string): string[] | undefined {
    return getObject<string[]>(store, `${KEY_PREFIX}${platform}`);
}

export function setLinkedPlatforms(platform: string, list: string[]): void {
    const family = loginFamily(platform);
    const cleaned = Array.from(
        new Set(list.filter(item => item && loginFamily(item) === family)),
    );
    setObject(store, `${KEY_PREFIX}${platform}`, cleaned);
}

/**
 * 这份登录态该写到哪些插件：自己 + 用户勾选的同族插件。
 * 只回写启用中的插件；跨族一律滤掉（即使存储里被写脏）。
 */
export function linkTargets(platform: string): string[] {
    const family = loginFamily(platform);
    const linked = getLinkedPlatforms(platform) ?? [];
    const targets: string[] = [];
    for (const candidate of [platform, ...linked]) {
        if (!candidate || loginFamily(candidate) !== family) {
            continue;
        }
        const plugin = PluginManager.getByPlatform(candidate);
        if (!plugin) {
            continue;
        }
        const entry = PluginManager.getSortedPlugins().find(
            item => item.instance.platform === candidate,
        );
        if (entry && entry.enabled === false) {
            continue;
        }
        if (!targets.includes(candidate)) {
            targets.push(candidate);
        }
    }
    return targets;
}

/**
 * 把插件给的登录凭据（通常是 JSON 串）翻成各插件声明的变量值。
 *
 * 不同插件声明的变量名不一样（有的只要 `cookie` 一整个串，有的拆成 `token`/`userid`），
 * 所以按「声明了什么就写什么」：对象里有同名键就直接写，没有就把整份拼成 cookie 串。
 */
export function credentialVariables(
    credential: string,
    platform: string,
): Record<string, string> {
    let parsed: Record<string, unknown> = {};
    try {
        const value = JSON.parse(credential);
        if (value && typeof value === 'object') {
            parsed = value as Record<string, unknown>;
        }
    } catch {
        // 非 JSON：整串就是一个凭据值，交给声明里第一个凭据变量
    }
    const keys = declaredVariables(platform)
        .map(item => String(item?.key ?? ''))
        .filter(key => /cookie|sessdata|token|auth|ticket|csrf/i.test(key));
    const out: Record<string, string> = {};
    const cookieLike = Object.keys(parsed)
        .filter(key => parsed[key] !== undefined && parsed[key] !== '')
        .map(key => `${key}=${String(parsed[key])}`)
        .join('; ');
    for (const key of keys) {
        if (Object.prototype.hasOwnProperty.call(parsed, key)) {
            out[key] = String(parsed[key]);
        } else if (/cookie|sessdata|auth|ticket/i.test(key) && cookieLike) {
            out[key] = cookieLike;
        } else if (/token/i.test(key) && parsed.token) {
            out[key] = String(parsed.token);
        } else if (!Object.keys(parsed).length) {
            out[key] = credential;
        }
    }
    return out;
}

/**
 * 把一份登录凭据写到「自己 + 被勾选的同族插件」。
 * 返回真正写成功的 platform 列表；跨平台的目标在这里被静默跳过（并已由 linkTargets 过滤）。
 */
export function pushCredential(platform: string, credential: string): string[] {
    const pushed: string[] = [];
    for (const target of linkTargets(platform)) {
        // 自己那一份由 pluginAccountStore.pushCredentialToPlugin 负责（映射规则更保守），这里只补勾选的多份
        if (target === platform) {
            continue;
        }
        const vars = credentialVariables(credential, target);
        if (!Object.keys(vars).length) {
            continue;
        }
        const plugin = PluginManager.getByPlatform(target);
        if (!plugin) {
            continue;
        }
        PluginManager.setUserVariables(plugin, {
            ...(PluginManager.getUserVariables(target) ?? {}),
            ...vars,
        });
        pushed.push(target);
    }
    return pushed;
}
