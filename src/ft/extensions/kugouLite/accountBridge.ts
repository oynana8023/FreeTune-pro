/**
 * 账号能力的「插件优先」桥（登录下沉第二步）
 *
 * 顺序与 authProvider 一致：
 *   1. 插件实现了方法 → 走插件（App 不参与厂商细节，插件换了接口也不用发版）
 *   2. 插件没实现 → 回落 App 内置实现（api.ts 的过渡期兼容）
 *
 * 为什么还留着内置实现：现在插件只覆盖了微信扫码/我的信息/签到；一旦插件没装、
 * 或用户装的是旧版插件，账号页仍然要能用。等这两条路径各自跑稳，再删内置实现。
 */
import PluginManager from "@/compat/pluginManager";

import * as legacy from "./api";

import type { AccountInfo, CheckInRecord } from "./api";

function pluginMethods(): Record<string, any> | undefined {
    return (PluginManager.getByPlatform("kugou-lite")?.methods ?? undefined) as
        | Record<string, any>
        | undefined;
}

function has(name: string): boolean {
    const methods = pluginMethods();
    return typeof methods?.[name] === "function";
}

export function usingPluginAuth(): boolean {
    return ["loginWxCreate", "loginWxPoll", "loginByWx"].every(has);
}

export async function wxQrCreate(): Promise<legacy.WxQr> {
    if (has("loginWxCreate")) {
        const res = await pluginMethods()!.loginWxCreate();
        if (!res?.uuid || !res?.content) {
            throw new Error("插件没有返回微信二维码");
        }
        return { uuid: String(res.uuid), content: String(res.content) };
    }
    return legacy.wxQrCreate();
}

export async function wxQrPoll(uuid: string): Promise<legacy.WxState> {
    if (has("loginWxPoll")) {
        const res = await pluginMethods()!.loginWxPoll(uuid);
        return { code: Number(res?.code) || 0, wxCode: res?.wxCode || "" };
    }
    return legacy.wxQrPoll(uuid);
}

export async function wxLogin(code: string): Promise<legacy.LoginResult> {
    if (has("loginByWx")) {
        const res = await pluginMethods()!.loginByWx(code);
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
    return legacy.wxLogin(code);
}

export async function fetchAccount(): Promise<AccountInfo | null> {
    if (has("getAccountInfo")) {
        return (await pluginMethods()!.getAccountInfo()) ?? null;
    }
    return legacy.fetchAccount();
}

export async function dailyCheckIn(force = false): Promise<CheckInRecord> {
    if (has("checkIn")) {
        return await pluginMethods()!.checkIn(force);
    }
    return legacy.dailyCheckIn(force);
}
