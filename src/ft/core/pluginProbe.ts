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
import { vendorOfItem } from '@ft/core/vendor';

import PluginManager from '@/compat/pluginManager';
import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';

import type { PluginMethods } from '@/core/plugin';
import type { MusicItem, PlaylistGroup, PlaylistItemBase } from '@/types';

const STORE = 'freetune_diag';
const KEY = 'plugin.probe.v1';
const STEP_TIMEOUT = 9000;

export type ProbeStatus = 'ok' | 'fail' | 'skip';

export interface ProbeStep {
    key: 'search' | 'rank' | 'play';
    label: string;
    status: ProbeStatus;
    ms: number;
    reason?: string;
}

export interface VendorProbe {
    id: string;
    name: string;
    steps: ProbeStep[];
}

export interface ProbeReport {
    platform: string;
    version: string;
    at: number;
    /** 插件级步骤（搜索这类不分厂商的） */
    steps: ProbeStep[];
    /** 按厂商拆开的链路结果：哪个平台挂了能直接看出来 */
    vendors: VendorProbe[];
    /** 全部 ok */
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
    key: ProbeStep['key'],
    label: string,
    run: () => Promise<unknown>,
): Promise<ProbeStep> {
    const start = Date.now();
    try {
        const value = await withTimeout(run());
        const ok = value !== undefined && value !== null;
        return {
            key,
            label,
            status: ok ? 'ok' : 'fail',
            ms: Date.now() - start,
            reason: ok ? undefined : '返回空',
        };
    } catch (e: unknown) {
        const reason = e instanceof Error ? e.message : String(e);
        return { key, label, status: 'fail', ms: Date.now() - start, reason };
    }
}

export function getLastProbe(): ProbeReport | undefined {
    try {
        return getObject<ProbeReport>(getOrCreateMMKV(STORE), KEY);
    } catch {
        return undefined;
    }
}

const VENDOR_NAME: Record<string, string> = {
    kugou: '酷狗',
    netease: '网易云',
    qq: 'QQ音乐',
};

type AnyMusic = MusicItem & { rawId?: string };

/** 同一个厂商的榜单：按 list 的 id/source 前缀认 */
function matchVendorList(vendor: string, list: PlaylistItemBase): boolean {
    const probe = `${list?.id ?? ''}|${list?.source ?? ''}`.toLowerCase();
    if (vendor === 'netease') return /ne_|ne:|netease/.test(probe);
    if (vendor === 'qq') return /qq/.test(probe);
    return !/ne_|ne:|netease|qq/.test(probe);
}

async function probeVendor(
    vendor: string,
    methods: PluginMethods,
    sample: AnyMusic | undefined,
    groups: PlaylistGroup[],
): Promise<VendorProbe> {
    const steps: ProbeStep[] = [];

    /*
     * 顺序反了：原来先「取链」再「榜单」，样本只能从搜索结果里挑。
     * 真机体检因此变成假阳性——酷狗/网易云/QQ 三项全是 `✕取链 0ms（搜索结果里没有该平台的歌）`，
     * 一项没测就判失败，用户看到「✕」却不知道是搜不到歌还是插件坏了。
     * 榜单是稳的（匿名也能拉到），所以先拉榜单，拿榜单一首当取链样本；搜索命中则优先用搜索的。
     */

    // 榜单：找到该平台的第一个榜，再拉详情；顺带给出取链样本
    let rankSong: AnyMusic | undefined;
    steps.push(
        await step('rank', '榜单', async () => {
            let list: PlaylistItemBase | undefined;
            for (const group of groups) {
                const arr = group?.data ?? [];
                const hit = arr.find(it => matchVendorList(vendor, it));
                if (hit) {
                    list = hit;
                    break;
                }
            }
            if (!list) {
                throw new Error('该平台没有榜单入口');
            }
            const detail = await methods.getTopListDetail(list, 1);
            const songs = detail?.musicList ?? [];
            if (!songs.length) {
                throw new Error('榜单详情为空');
            }
            rankSong = songs[0];
            return detail;
        }),
    );

    // 播放取链：优先搜索命中，其次榜单第一首（两者都拿不到才算真失败）
    steps.push(
        await step('play', '取链', async () => {
            const candidate = sample ?? rankSong;
            if (!candidate) {
                throw new Error('搜索与榜单都没有该平台的歌，取链未测到');
            }
            const res = await methods.getMediaSource(
                candidate as MusicItem,
                'standard',
            );
            const url = typeof res === 'string' ? res : res?.url;
            if (!url || !/^https?:/.test(String(url))) {
                throw new Error('取链为空（可能需要登录或该曲无版权）');
            }
            return res;
        }),
    );

    return { id: vendor, name: VENDOR_NAME[vendor] ?? vendor, steps };
}

/** 跑一次体检；没有已装插件时返回 undefined */
export async function runPluginProbe(
    platform?: string,
): Promise<ProbeReport | undefined> {
    const plugin = platform
        ? PluginManager.getByPlatform(platform)
        : PluginManager.getSortedPlugins().find(p => p.enabled);
    if (!plugin) {
        return undefined;
    }
    const methods = plugin.methods as PluginMethods;
    const steps: ProbeStep[] = [];
    let items: AnyMusic[] = [];

    steps.push(
        await step('search', '搜索', async () => {
            /*
             * 参数顺序是 (关键词, 页码, 类型)。以前写成 ("周杰伦", "music", 1)：
             * 页码位塞了字符串，插件拼出来的请求 page=music，接口直接回空，
             * 于是体检永远显示「✕ 搜索 86ms 返回空」——看着像搜索坏了，其实是我们自己调错。
             */
            const res = await methods.search('周杰伦', 1, 'music');
            items = res?.data ?? [];
            if (!items.length) {
                // 明确区分「搜索无结果」与「插件报错」：前者多半是关键词/风控，不是你装的包坏了
                throw new Error('搜索无结果（关键词或风控），不代表插件坏了');
            }
            return res;
        }),
    );

    let groups: PlaylistGroup[] = [];
    try {
        groups = (await withTimeout(methods.getTopLists())) ?? [];
    } catch {
        groups = [];
    }

    const present = new Set<string>();
    for (const it of items) {
        const v = vendorOfItem(
            it as unknown as Parameters<typeof vendorOfItem>[0],
        );
        if (v) present.add(v);
    }
    // 榜单里出现但搜索没覆盖到的厂商也一起体检
    for (const group of groups) {
        const arr = group?.data ?? [];
        for (const it of arr) {
            const v = vendorOfItem(
                it as unknown as Parameters<typeof vendorOfItem>[0],
            );
            if (v) present.add(v);
        }
    }
    if (!present.size) {
        ['kugou', 'netease', 'qq'].forEach(v => present.add(v));
    }

    const vendors: VendorProbe[] = [];
    for (const vendor of ['kugou', 'netease', 'qq'].filter(v =>
        present.has(v),
    )) {
        const sample = items.find(
            it =>
                vendorOfItem(
                    it as unknown as Parameters<typeof vendorOfItem>[0],
                ) === vendor,
        );
        vendors.push(await probeVendor(vendor, methods, sample, groups));
    }

    const report: ProbeReport = {
        platform: plugin.platform,
        version: String((plugin as any).version ?? ''),
        at: Date.now(),
        steps,
        vendors,
        pass:
            steps.every(s => s.status === 'ok') &&
            vendors.every(v => v.steps.every(s => s.status === 'ok')),
    };
    try {
        setObject(getOrCreateMMKV(STORE), KEY, report);
    } catch {
        // 落盘失败不影响展示
    }
    return report;
}
