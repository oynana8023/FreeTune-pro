/**
 * 账号能力的插件单实现（登录下沉完结）
 *
 * 以前这里有「插件优先 + 回落 App 内置 api.ts」两条路：插件缺方法就偷偷走内置实现。
 * 结果同一个 51002 可能来自插件、也可能来自内置那套（两套设备号、两套签名），
 * 排查时分不清该怪谁，用户也被来回甩。
 *
 * 现在**只走插件**。插件没装或版本太旧，就直接给一句明确的错：
 * 「需要安装/更新夏风Pro」，而不是让用户对着一个必然失败的按钮反复点。
 */
import PluginManager from "@/compat/pluginManager";

import { readCookie, saveCheckIn, lastCheckIn } from "./api";

import type { AccountInfo, CheckInRecord, LoginResult, WxQr, WxState } from "./api";

/**
 * 登录能力不再绑死某个 platform 名 / 版本号：
 * 只要已装、已启用，且实现了登录相关方法（qr 或状态自检），谁先声明用谁。
 * 标准名 kugou-lite 与仓库习惯名 kg-lite 优先，其余插件按排序兜底。
 */
const PREFERRED = ["kugou-lite", "kg-lite"];

/** 酷狗家族判定：标准名 / 仓库习惯名 / 名字里带 kugou（如 kugou-source） */
function isKugouFamily(platform: string): boolean {
    const name = String(platform ?? "").toLowerCase();
    return PREFERRED.includes(platform) || name.startsWith("kg-") || name.includes("kugou");
}

/**
 * 解析本账号页该用哪个插件。
 *
 * 只认酷狗家族：以前这里有一条「任何有方法的插件」兜底，装了网易云/QQ 时
 * 账号页会绑到它们身上——扫码出的是别家的码，签到写进别家的变量，
 * 报出来的错还叫「酷狗插件版本过旧」。宁可明确说「没装酷狗插件」。
 */
interface IAuthPluginHandle {
    platform: string;
    /** 扩展方法面（登录 / 签到 / 账号信息都在这里，不在 methods） */
    methods: Record<string, any>;
    supports: (name: string) => boolean;
}

function authPlugin(): IAuthPluginHandle | null {
    const all = PluginManager.getSortedPlugins().filter(p => p.enabled);
    const ordered = [
        ...all.filter(p => PREFERRED.includes(p.platform)),
        ...all.filter(p => !PREFERRED.includes(p.platform) && isKugouFamily(p.platform ?? "")),
    ];
    for (const plugin of ordered) {
        const methods = plugin.ext as unknown as Record<string, any> | undefined;
        // 存在性看 supportedMethods：包装器恒存在，typeof 会把每个插件都认成「有登录」
        const supported = plugin.supportedMethods as ReadonlySet<string> | undefined;
        const supports = (name: string) => !!supported?.has(name);
        if (
            methods &&
            (supports("loginQrCreate") ||
                supports("getAuthStatus") ||
                supports("loginWxCreate") ||
                supports("checkIn"))
        ) {
            return { platform: plugin.platform, methods, supports };
        }
    }
    return null;
}

/**
 * 扫码能力分层：缺哪个方法就说哪个，不再把所有情况都盖成「没有支持登录的插件」。
 *
 * 真机上的典型错案：插件写了 loginQrCreate 但漏了 loginQrPoll，
 * 于是扫码按钮说「没装插件」、微信按钮却能认出插件，两个提示自相矛盾。
 */
export type QrCapabilityState = "ready" | "no-plugin" | "no-create" | "no-poll";

export interface IQrCapability {
    state: QrCapabilityState;
    platform: string | null;
}

export function qrCapability(): IQrCapability {
    const plugin = authPlugin();
    if (!plugin) {
        return { state: "no-plugin", platform: null };
    }
    if (!plugin.supports("loginQrCreate")) {
        return { state: "no-create", platform: plugin.platform };
    }
    if (!plugin.supports("loginQrPoll")) {
        return { state: "no-poll", platform: plugin.platform };
    }
    return { state: "ready", platform: plugin.platform };
}

/** 能力缺失时的可读文案（区分「没装」「缺创建」「缺轮询」） */
export function qrUnavailableText(state: QrCapabilityState, platform?: string | null): string {
    const name = platform ? `「${platform}」` : "";
    switch (state) {
        case "no-create":
            return `插件${name}没有提供扫码登录（缺 loginQrCreate），可试微信登录，或在账号页粘贴 Cookie`;
        case "no-poll":
            return `插件${name}只实现了 loginQrCreate、缺 loginQrPoll（协议 v2 不完整），扫码后无法确认登录，请更新插件`;
        case "ready":
            return "";
        default:
            return "当前没有支持登录的插件，先装一个带登录能力的音源（设置 → 音源 → 插件管理）";
    }
}

/** 酷狗扫码：创建（返回文本链接或图片二维码，二者都可能有） */
export async function qrCreate(): Promise<{ key: string; content: string; image: string }> {
    const capability = qrCapability();
    if (capability.state !== "ready") {
        throw new Error(qrUnavailableText(capability.state, capability.platform));
    }
    const methods = authPlugin()?.methods;
    if (!methods) {
        throw new Error(qrUnavailableText("no-plugin"));
    }
    const res = (await methods.loginQrCreate()) ?? {};
    if (!res?.key) {
        throw new Error("插件没有返回二维码 key");
    }
    return {
        key: String(res.key),
        content: res.qrUrl ? String(res.qrUrl) : res.content ? String(res.content) : "",
        image: res.qrImage ? String(res.qrImage) : "",
    };
}

/** 酷狗扫码：轮询（成功时 credential 由插件给，形如 {token,userid,dfid,mid} 的 JSON 串） */
export async function qrPoll(key: string): Promise<{
    status: "waiting" | "scanned" | "success" | "failed" | "expired";
    credential?: string;
}> {
    const capability = qrCapability();
    if (capability.state !== "ready") {
        throw new Error(qrUnavailableText(capability.state, capability.platform));
    }
    const methods = authPlugin()?.methods;
    if (!methods) {
        throw new Error(qrUnavailableText("no-plugin"));
    }
    const res = (await methods.loginQrPoll(key)) ?? {};
    const map: Record<string, "waiting" | "scanned" | "success" | "failed" | "expired"> = {
        waiting: "waiting",
        scanned: "scanned",
        success: "success",
        failed: "failed",
        expired: "expired",
    };
    return {
        status: map[String(res.status)] ?? "failed",
        credential: res.credential ? String(res.credential) : undefined,
    };
}

function pluginMethods(): Record<string, any> | undefined {
    return authPlugin()?.methods;
}

export function authPluginPlatform(): string | null {
    return authPlugin()?.platform ?? null;
}

function has(name: string): boolean {
    return authPlugin()?.supports(name) ?? false;
}

function requirePlugin(): Record<string, any> {
    const methods = pluginMethods();
    if (!methods) {
        throw new Error("当前没有已启用的酷狗插件：先装（或启用）一个带登录能力的酷狗音源（设置 → 音源 → 插件管理）");
    }
    return methods;
}

/** 该平台是否具备登录能力（协议 v2 四方法齐全） */
export function usingPluginAuth(): boolean {
    // 有扫码创建 + 轮询就算能登录；自检/退出只是增强项，不参与门槛
    return has("loginQrCreate") && has("loginQrPoll");
}

export interface AuthStatus {
    hasToken: boolean;
    tokenLength: number;
    source?: string;
    dfid?: string;
}

/** 读插件自己的登录态：这是「插件到底有没有收到 token」的唯一事实来源 */
export async function getAuthStatus(): Promise<AuthStatus> {
    const methods = requirePlugin();
    if (!has("getAuthStatus")) {
        // 插件没实现自检不算错误：按「未知」返回，不拦登录
        return { hasToken: false, tokenLength: 0 };
    }
    const status = (await methods.getAuthStatus()) ?? {};
    return {
        hasToken: status.hasToken === true || status.loggedIn === true,
        tokenLength: Number(status.tokenLength ?? 0),
        source: status.source,
        dfid: status.dfid,
    };
}

export async function wxQrCreate(): Promise<WxQr> {
    const methods = requirePlugin();
    if (!has("loginWxCreate")) {
        throw new Error("当前插件未提供微信扫码");
    }
    const res = await methods.loginWxCreate();
    if (!res?.uuid || !res?.content) {
        throw new Error("插件没有返回微信二维码");
    }
    return { uuid: String(res.uuid), content: String(res.content) };
}

export async function wxQrPoll(uuid: string): Promise<WxState> {
    const methods = requirePlugin();
    if (!has("loginWxPoll")) {
        throw new Error("当前插件未提供微信扫码");
    }
    const res = await methods.loginWxPoll(uuid);
    return { code: Number(res?.code) || 0, wxCode: res?.wxCode || "" };
}

export async function wxLogin(code: string): Promise<LoginResult> {
    const methods = requirePlugin();
    if (!has("loginByWx")) {
        throw new Error("当前插件未提供微信登录");
    }
    const res = await methods.loginByWx(code);
    if (!res?.token) {
        throw new Error("插件没有返回登录 token");
    }
    return {
        token: String(res.token),
        userid: String(res.userid ?? 0),
        // 插件登录用的是插件自己的设备号，必须带回来存下，否则重启后 token 换了设备就 51002
        dfid: res.dfid ? String(res.dfid) : undefined,
        mid: res.mid ? String(res.mid) : undefined,
        vipType: res.vipType,
        vipToken: res.vipToken,
    };
}

export async function fetchAccount(): Promise<AccountInfo | null> {
    const methods = requirePlugin();
    if (!has("getAccountInfo")) {
        return null;
    }
    return (await methods.getAccountInfo()) ?? null;
}

/** 每日签到（领当天 VIP 时长）；结果存本地给账号页回显 */
export async function dailyCheckIn(force = false): Promise<CheckInRecord> {
    const methods = requirePlugin();
    if (!has("checkIn")) {
        throw new Error("当前插件未提供签到");
    }
    // 同一天已签到成功就不重复请求（插件内部也有缓存，这里省一次网络）
    const last = lastCheckIn();
    const today = beijingDate();
    if (!force && last?.date === today && last.ok) {
        return last;
    }
    const record = (await methods.checkIn(force)) as CheckInRecord;
    if (record && typeof record === "object" && record.date) {
        saveCheckIn(record);
    }
    return record;
}

/**
 * 登录态健康度（首页用来决定要不要提示登录）
 *
 * 只读本地与插件状态，不再发「自检取链」请求：
 * 那条请求以前每次启动都跑一遍，白耗一次网络；失败还和真实的播放失败混在一起，
 * 用户会同时看到「登录没问题」和「播不出来」两条互相矛盾的提示。
 * 「能不能播」交给播放链路自己报。
 */
export async function cookieHealth(): Promise<{
    valid: boolean;
    daysLeft: number;
}> {
    const methods = pluginMethods();
    if (!methods || !has("getAuthStatus")) {
        return { valid: false, daysLeft: -1 };
    }
    let hasToken = false;
    try {
        const status = (await methods.getAuthStatus()) ?? {};
        hasToken = status.hasToken === true || status.loggedIn === true;
    } catch {
        hasToken = false;
    }
    if (!hasToken) {
        return { valid: false, daysLeft: -1 };
    }
    const cookie = readCookie();
    if (typeof cookie?.expiresAt === "number" && cookie.expiresAt > 0) {
        return {
            valid: true,
            daysLeft: Math.floor((cookie.expiresAt - Date.now()) / 86400000),
        };
    }
    return { valid: true, daysLeft: -1 };
}

function beijingDate(): string {
    const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(
        now.getUTCDate(),
    ).padStart(2, "0")}`;
}
