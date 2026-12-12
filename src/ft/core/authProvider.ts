/**
 * 账号能力桥（登录下沉第一步）
 *
 * 目标：App 的账号页不再直接 import 某个具体厂商的 api，而是问「这个平台有没有登录能力」。
 * 顺序：
 *   1. 插件实现了协议 v2 的四个鉴权方法（loginQrCreate / loginQrPoll / getAuthStatus / logout）
 *      → 直接走插件，App 不参与任何厂商细节；
 *   2. 插件没实现 → 回落到 App 内置的酷狗实现（过渡期兼容，后续会删除）。
 *
 * 这样以后接网易云/QQ 登录时，只要插件补方法，App 不用发版。
 */
import {
    clearCookie as clearKugouCookie,
    qrCreate as kugouQrCreate,
    qrPoll as kugouQrPoll,
} from "@ft/extensions/kugouLite/api";

import PluginManager from "@/compat/pluginManager";


export interface AuthStatus {
    loggedIn: boolean;
    nickname?: string;
    avatar?: string;
}

export interface QrTicket {
    key: string;
    /** 二维码内容（扫码链接）；插件也可能直接给 qrImage(data URL) */
    content?: string;
    qrImage?: string;
}

export interface QrPollResult {
    status: "waiting" | "scanned" | "success" | "failed" | "expired";
    message?: string;
    /** 插件返回的登录凭据（由 App 原样存储并在下次启动推回插件） */
    credential?: string;
}

export interface AuthProvider {
    /** 归属：插件 platform 或内置实现标识 */
    id: string;
    getStatus(): Promise<AuthStatus | null>;
    qrCreate(): Promise<QrTicket>;
    qrPoll(key: string): Promise<QrPollResult>;
    logout(): Promise<void>;
}

/** 插件方法存在性：协议 v2 四方法齐全才算支持 */
export function pluginSupportsAuth(platform: string): boolean {
    const plugin = PluginManager.getByPlatform(platform);
    const methods = plugin?.methods as any;
    return !!(
        methods &&
        typeof methods.loginQrCreate === "function" &&
        typeof methods.loginQrPoll === "function" &&
        typeof methods.getAuthStatus === "function" &&
        typeof methods.logout === "function"
    );
}

/** 把插件的协议方法包成 provider */
function pluginProvider(platform: string): AuthProvider {
    const plugin = PluginManager.getByPlatform(platform);
    const methods = plugin?.methods as any;
    return {
        id: platform,
        async getStatus() {
            return (await methods.getAuthStatus()) ?? null;
        },
        async qrCreate() {
            const res = await methods.loginQrCreate();
            if (!res?.key) {
                throw new Error("插件没有返回二维码 key");
            }
            return {
                key: String(res.key),
                content: res.qrUrl ?? res.content,
                qrImage: res.qrImage,
            };
        },
        async qrPoll(key: string) {
            const res = await methods.loginQrPoll(key);
            const map: Record<string, QrPollResult["status"]> = {
                waiting: "waiting",
                scanned: "scanned",
                success: "success",
                failed: "failed",
                expired: "expired",
            };
            return {
                status: map[String(res?.status)] ?? "failed",
                message: res?.message,
                credential: res?.credential,
            };
        },
        async logout() {
            await methods.logout();
        },
    };
}

/** 内置过渡实现（酷狗概念版） */
const builtinKugou: AuthProvider = {
    id: "builtin:kugou",
    async getStatus() {
        return null; // 状态由账号页的 fetchAccount 负责，这里不重复请求
    },
    async qrCreate() {
        const { key, content } = await kugouQrCreate();
        return { key, content };
    },
    async qrPoll(key: string) {
        const state = await kugouQrPoll(key);
        if (state.status === 4 && state.token) {
            return {
                status: "success",
                credential: JSON.stringify({
                    token: state.token,
                    userid: state.userid,
                }),
            };
        }
        const map: Record<number, QrPollResult["status"]> = {
            0: "expired",
            1: "waiting",
            2: "scanned",
        };
        return { status: map[state.status] ?? "failed" };
    },
    async logout() {
        clearKugouCookie();
    },
};

/** 插件鉴权链路在本进程内失败过一次：后续一律回落内置实现，避免反复踩同一个坑 */
let pluginAuthBroken = false;

/**
 * 取当前平台的登录能力。
 * @param platform 插件 platform；不传则取第一个已装且声明了登录能力的插件
 */
export function getAuthProvider(platform?: string): AuthProvider {
    const candidates = platform
        ? [platform]
        : PluginManager.getSortedPlugins()
              .filter(p => p.enabled)
              .map(p => p.platform);
    if (pluginAuthBroken) {
        return builtinKugou;
    }
    for (const candidate of candidates) {
        if (pluginSupportsAuth(candidate)) {
            const provider = pluginProvider(candidate);
            return {
                ...provider,
                async qrCreate() {
                    try {
                        return await provider.qrCreate();
                    } catch {
                        // 插件拿不到二维码（签名/版本不对）时退回内置实现，
                        // 本轮起该进程不再尝试插件，登录不至于整条链路断掉
                        pluginAuthBroken = true;
                        return builtinKugou.qrCreate();
                    }
                },
            };
        }
    }
    return builtinKugou;
}
