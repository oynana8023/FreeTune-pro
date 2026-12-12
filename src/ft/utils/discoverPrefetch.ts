/**
 * 发现页数据预加载（解决「启动后首页先是空的、要等拉取」）
 *
 * 思路：用户点开 App 后启动页有几秒窗口期。在 bootstrap 里插件就绪的那一刻，
 * 就把上次的发现页缓存（Banner 歌曲 / 推荐歌单 / 排行榜）从 MMKV 读进内存快照。
 * 首页各板块挂载时同步读这份内存快照 —— 不需要等 effect、不需要等网络，
 * 首帧就能渲染出上次的数据，真正做到「点开即有」。
 *
 * 同时统一发现页三类缓存的 key 计算，避免各模块各算一套导致预热读不到。
 */
import { readEnvelope, writeCache } from "@ft/utils/queryCache";
import { atom, getDefaultStore, useAtomValue } from "jotai";

import PluginManager from "@/compat/pluginManager";

export type DiscoverCacheType =
    | "surpriseSongs"
    | "recommendSheets"
    | "topList"
    | "genreBlindBox"
    | "newReleases";

/** 统一计算发现页缓存 key（插件指纹隔离，插件变动自动失效） */
export function getDiscoverCacheKey(type: DiscoverCacheType): string {
    const ability =
        type === "recommendSheets"
            ? "getRecommendSheetsByTag"
            : "getTopLists";
    let hashes = "";
    try {
        hashes = PluginManager.getSortedPluginsWithAbility(ability)
            .map(p => p.hash)
            .sort()
            .join(",");
    } catch {
        // 插件系统未就绪时退化为无后缀 key，与数据源侧保持一致
    }
    return `discover.${type}.${hashes}`;
}

/** 内存快照：key -> data（只存 data，新鲜度判断仍在各数据源侧） */
const memory = new Map<string, unknown>();

/**
 * 数据版本计数器：每当后台刷新把新数据落地时 +1。
 * 页面订阅它即可在后台数据到达后自动重读内存快照刷新 UI，
 * 无需等待前台请求、也不阻塞交互。
 */
const dataVersionAtom = atom(0);

/** 订阅发现页数据版本（后台刷新落地后变化） */
export function useDiscoverDataVersion(): number {
    return useAtomValue(dataVersionAtom);
}

/** bump 数据版本，通知订阅页面重读内存快照 */
function bumpVersion(): void {
    getDefaultStore().set(dataVersionAtom, v => v + 1);
}

/** 写入内存快照（数据源写缓存时同步调用，保证内存与磁盘一致） */
export function setMemoryCache<T>(key: string, data: T): void {
    memory.set(key, data);
}

/** 同步读内存快照；未预热返回 undefined */
export function getMemoryCache<T>(key: string): T | undefined {
    return memory.get(key) as T | undefined;
}

/**
 * 预热：把三类发现页缓存从磁盘读进内存。
 * 必须在插件 setup 完成后调用（key 依赖插件指纹）。
 * 同步、轻量，仅 3 次 MMKV 读取。
 */
export function prefetchDiscoverData(): void {
    (["surpriseSongs", "recommendSheets", "topList", "genreBlindBox"] as const).forEach(
        type => {
            const key = getDiscoverCacheKey(type);
            try {
                const env = readEnvelope(key);
                if (env?.data) {
                    memory.set(key, env.data);
                }
            } catch {
                // 单条预热失败不影响其它
            }
        },
    );
}

/**
 * 写磁盘缓存 + 同步内存快照 + 通知页面刷新（前台无感，后台落地）。
 *
 * 去重优化：短时间内同一 key 的重复写入只 bump 一次版本。
 * 多个后台请求陆续落地时，若每次都 bumpVersion，会让三个板块 + Banner
 * 反复重渲染 —— 这是下拉刷新"卡顿"的重要来源。合并到一次通知即可。
 */
const lastBumpAt = new Map<string, number>();
const BUMP_THROTTLE = 800;

/**
 * 静默写入：只落磁盘 + 内存快照，不 bump 数据版本、不通知页面重渲染。
 *
 * 用途：榜单封面这类「派生字段」的后台补全。它只是给已展示的卡片补一张图，
 * 不该触发整个板块（以及订阅 dataVersion 的 Banner/其它板块）重渲染——
 * 那正是下拉刷新后界面卡顿、以及「改一个封面全页抖一遍」的来源。
 * 卡片自身的 setItems 已负责局部更新，这里只需让下次冷启动能秒出封面。
 */
export function writeDiscoverCacheSilent<T>(key: string, data: T): void {
    writeCache(key, data);
    setMemoryCache(key, data);
}

export function writeDiscoverCache<T>(key: string, data: T): void {
    writeCache(key, data);
    setMemoryCache(key, data);
    const now = Date.now();
    const last = lastBumpAt.get(key) ?? 0;
    if (now - last >= BUMP_THROTTLE) {
        lastBumpAt.set(key, now);
        bumpVersion();
    }
}
