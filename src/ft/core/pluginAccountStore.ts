/**
 * 多插件账号存储：按 platform 各存一份登录凭据
 *
 * 设计要点：
 *   1. 每个插件独立一份 credential（QQ 登 QQ、网易登网易、酷狗登酷狗，互不覆盖）；
 *   2. 凭据只存本机，不参与备份、不上传；
 *   3. 保存后立刻按插件声明的用户变量把凭据推回去，冷启动时再推一次。
 */
import pluginManager from "@/compat/pluginManager";
import { getObject, getOrCreateMMKV, setObject } from "@/infra/storage";


export interface PluginAccountRecord {
    platform: string;
    /** 插件登录成功后原样返回的凭据串（通常是 JSON） */
    credential: string;
    /** 昵称等展示信息，插件没给就空着 */
    nickname?: string;
    avatar?: string;
    at: number;
}

const store = getOrCreateMMKV("plugin-accounts");

function keyOf(platform: string): string {
    return `account:${platform}`;
}

export function readAccount(platform: string): PluginAccountRecord | null {
    const record = getObject<PluginAccountRecord>(store, keyOf(platform));
    return record?.credential ? record : null;
}

/** 已登录的插件清单（设置页用来展示账号入口） */
export function listLoggedInPlatforms(): string[] {
    const ids = store.getAllKeys();
    return ids
        .filter(id => id.startsWith("account:"))
        .map(id => id.slice("account:".length))
        .filter(platform => Boolean(readAccount(platform)));
}

/**
 * 把凭据写进插件变量。
 *
 * 协议层没有「凭据→变量」的映射声明，所以这里做保守推断：
 *   - 有声明 cookie 变量的，cookie 里放原始凭据串；
 *   - 有声明 token 变量的，放解析出来的 token；
 *   - 其余声明过的变量名，若凭据 JSON 里有同名字段，一并写进去；
 *   - 一个都没声明时，至少写 cookie/token 两个常见键。
 */
export function pushCredentialToPlugin(platform: string): void {
    const plugin = pluginManager.getByPlatform(platform);
    const record = readAccount(platform);
    if (!plugin || !record) {
        return;
    }
    let parsed: Record<string, unknown> = {};
    try {
        const value = JSON.parse(record.credential) as unknown;
        if (value && typeof value === "object") {
            parsed = value as Record<string, unknown>;
        }
    } catch {
        // 凭据不是 JSON：只按原始串写 cookie
    }
    const declared = (plugin.instance.userVariables ?? []) as Array<{
        key: string;
    }>;
    const keys = declared.map(variable => variable.key);
    const vars: Record<string, string> = {};
    if (!keys.length || keys.includes("cookie")) {
        vars.cookie = record.credential;
    }
    if (keys.includes("token")) {
        vars.token = String(parsed.token ?? record.credential);
    }
    for (const key of keys) {
        if (key === "cookie" || key === "token") {
            continue;
        }
        const value = parsed[key];
        if (typeof value === "string" || typeof value === "number") {
            vars[key] = String(value);
        }
    }
    pluginManager.setUserVariables(platform, vars);
}

export function saveAccount(
    platform: string,
    credential: string,
    info?: { nickname?: string; avatar?: string },
): void {
    setObject(store, keyOf(platform), {
        platform,
        credential,
        nickname: info?.nickname,
        avatar: info?.avatar,
        at: Date.now(),
    } satisfies PluginAccountRecord);
    pushCredentialToPlugin(platform);
}

export function clearAccount(platform: string): void {
    store.remove(keyOf(platform));
}

/** 冷启动：把所有已存凭据重新推回对应插件（插件升级后变量会丢） */
export function pushAllCredentials(): void {
    for (const platform of listLoggedInPlatforms()) {
        pushCredentialToPlugin(platform);
    }
}
