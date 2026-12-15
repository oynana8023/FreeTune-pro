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

/** 插件方法存在性：有扫码创建 + 轮询就能登录；自检/退出缺失只降级，不做门槛 */
export function pluginSupportsAuth(platform: string): boolean {
    const plugin = PluginManager.getByPlatform(platform);
    const supported = plugin?.supportedMethods;
    // 必须看 supportedMethods：methods 上的包装器恒存在，typeof 永远为 true
    return !!(
        supported &&
        supported.has("loginQrCreate" as never) &&
        supported.has("loginQrPoll" as never)
    );
}

/** 把插件的协议方法包成 provider */
function pluginProvider(platform: string): AuthProvider {
    const plugin = PluginManager.getByPlatform(platform);
    // 鉴权方法在扩展面 ext 上（methods 是协议归口，不含登录）
    const methods = plugin?.ext as any;
    const supported = plugin?.supportedMethods;
    return {
        id: platform,
        async getStatus() {
            if (!supported?.has("getAuthStatus" as never)) {
                return null;
            }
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
            if (supported?.has("logout" as never)) {
                await methods.logout();
            }
        },
    };
}

/** 同一音源的不同 platform 写法（装了 kg-lite、路由却传 kugou-lite 时也要认得上） */
const PLATFORM_ALIASES: Record<string, string[]> = {
    "kugou-lite": ["kg-lite"],
    "kg-lite": ["kugou-lite"],
};

/**
 * 取当前平台的登录能力。
 * @param platform 插件 platform；不传则取第一个已装且声明了登录能力的插件
 */
export function getAuthProvider(platform?: string): AuthProvider | null {
    const candidates = platform
        ? [platform, ...(PLATFORM_ALIASES[platform] ?? [])]
        : PluginManager.getSortedPlugins()
              .filter(p => p.enabled)
              .map(p => p.platform);
    for (const candidate of candidates) {
        if (pluginSupportsAuth(candidate)) {
            return pluginProvider(candidate);
        }
    }
    // 没有插件就不再偷偷走内置实现：内置那套和插件是两套设备号/签名，
    // 混着用只会让「登录成功但播不了」变成一团乱麻。交回页面提示用户装/更新插件。
    return null;
}
