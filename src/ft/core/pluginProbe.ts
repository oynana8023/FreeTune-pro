/**
 * 插件体检（协议 v2 P1）
 *
 * 一键跑三条最关键的链路：搜索 → 榜单 → 播放取链。
 * 目的：装完/更新后立刻知道这个包还能不能用，而不是等用户点播时才发现坏了。
 *
 * 设计原则：
 * - 只调协议内公开方法，不碰厂商私有接口；
 * - 每一步独立超时，单步失败不影响其它步骤；
 * - 结果落 MMKV（带时间戳），重启后仍能看到上次体检结论。
 */
import { getObject, getOrCreateMMKV, setObject } from "@/infra/storage";
import PluginManager from "@/compat/pluginManager";

const STORE = "freetune_diag";
const KEY = "plugin.probe.v1";
const STEP_TIMEOUT = 9000;

export type ProbeStatus = "ok" | "fail" | "skip";

export interface ProbeStep {
    key: "search" | "rank" | "play";
    label: string;
    status: ProbeStatus;
    ms: number;
    reason?: string;
}

export interface ProbeReport {
    platform: string;
    version: string;
    at: number;
    steps: ProbeStep[];
    /** 三条全 ok */
    pass: boolean;
}

function withTimeout<T>(p: Promise<T>, ms = STEP_TIMEOUT): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`超时 ${ms}ms`)), ms);
        p.then(
            v => {
                clearTimeout(timer);
                resolve(v);
            },
            e => {
                clearTimeout(timer);
                reject(e);
            },
        );
    });
}

async function step(
    key: ProbeStep["key"],
    label: string,
    run: () => Promise<unknown>,
): Promise<ProbeStep> {
    const start = Date.now();
    try {
        const value = await withTimeout(run());
        const ok = value !== undefined && value !== null;
        return { key, label, status: ok ? "ok" : "fail", ms: Date.now() - start, reason: ok ? undefined : "返回空" };
    } catch (e: any) {
        return { key, label, status: "fail", ms: Date.now() - start, reason: String(e?.message || e) };
    }
}

export function getLastProbe(): ProbeReport | undefined {
    try {
        return getObject<ProbeReport>(getOrCreateMMKV(STORE), KEY);
    } catch {
        return undefined;
    }
}

/** 跑一次体检；没有已装插件时返回 undefined */
export async function runPluginProbe(platform?: string): Promise<ProbeReport | undefined> {
    const plugin = platform
        ? PluginManager.getByPlatform(platform)
        : PluginManager.getSortedPlugins().find(p => p.enabled);
    if (!plugin) {
        return undefined;
    }
    const methods = plugin.methods as any;
    const steps: ProbeStep[] = [];

    steps.push(
        await step("search", "搜索", async () => {
            const res = await methods.search("周杰伦", "music", 1);
            return res && (res.data || []).length ? res : undefined;
        }),
    );

    // 榜单：先取分组，再拿第一组的第一个榜详情
    let firstSong: any;
    steps.push(
        await step("rank", "榜单", async () => {
            const groups = await methods.getTopLists();
            const list = groups?.[0]?.data?.[0] ?? groups?.[0]?.topList?.[0];
            if (!list) {
                throw new Error("榜单分组为空");
            }
            const detail = await methods.getTopListDetail(list, 1);
            firstSong = detail?.musicList?.[0] ?? detail?.data?.[0];
            if (!firstSong) {
                throw new Error("榜单详情无歌曲");
            }
            return detail;
        }),
    );

    steps.push(
        await step("play", "播放取链", async () => {
            if (!firstSong) {
                throw new Error("没有可试播的歌曲（榜单步骤先失败）");
            }
            const res = await methods.getMediaSource(firstSong, "standard");
            const url = typeof res === "string" ? res : res?.url;
            if (!url || !/^https?:/.test(String(url))) {
                throw new Error("取链为空");
            }
            return res;
        }),
    );

    const report: ProbeReport = {
        platform: plugin.platform,
        version: String((plugin as any).version ?? ""),
        at: Date.now(),
        steps,
        pass: steps.every(s => s.status === "ok"),
    };
    try {
        setObject(getOrCreateMMKV(STORE), KEY, report);
    } catch {
        // 落盘失败不影响展示
    }
    return report;
}
