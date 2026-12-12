/**
 * FreeTune 表层兼容层：pluginManager
 *
 * FreeTune 旧 API 用 `hash` 做插件标识、用 `getSortedPlugins` 拿排好序的启用插件；
 * 上游以 `platform` 为身份键，顺序存在 `getOrder()`。这里做双向翻译，不改存储。
 */
import { readFile } from '@dr.pogodin/react-native-fs';
import {
    toLegacyPlugin,
    toRawPlugin,
} from '@ft/core/legacyPlugin';
import { useEffect, useMemo, useReducer } from 'react';

import { hasPluginAbility } from '@/compat/pluginAbility';
import { pluginManager } from '@/core/plugin';
import { PluginCapability } from '@/core/plugin/capabilities';
import {
    usePluginEnabled as useUpstreamPluginEnabled,
    usePlugins as useUpstreamPlugins,
} from '@/core/plugin/hooks';

import type { InstallResult, Plugin } from '@/core/plugin/types';
import type { MediaBase } from '@/types';
import type { ILegacyPlugin, PluginKey } from '@ft/core/legacyPlugin';
import type { IInstallPluginResult } from '@ft/types/core/pluginManager';

export type { Plugin, PluginCapability, ILegacyPlugin, PluginKey };

/** 旧视图包装（UI 层拿 name / instance / primaryKey） */
function legacy(p: Plugin): ILegacyPlugin {
    const view = toLegacyPlugin(p);
    view.enabled = pluginManager.isEnabled(p.platform);
    return view;
}

/** 旧键（hash / platform / 旧视图 / 上游实体）→ 上游实体 */
function resolve(key: PluginKey | ILegacyPlugin): Plugin | undefined {
    return toRawPlugin(key, hash => pluginManager.getAll().find(p => p.hash === hash));
}

/** 按用户自定义顺序排好的全部插件（未启用排在后面） */
function sortPlugins(list: Plugin[]): Plugin[] {
    const order = pluginManager.getOrder();
    const rank = new Map(order.map((platform, i) => [platform, i]));
    return [...list].sort((a, b) => {
        const ra = rank.get(a.platform) ?? Number.MAX_SAFE_INTEGER;
        const rb = rank.get(b.platform) ?? Number.MAX_SAFE_INTEGER;
        return ra - rb;
    });
}

const pluginManagerCompat = {
    async setup(): Promise<void> {
        await pluginManager.setup();
    },

    // —— 查询 ——
    getByHash(hash: string): ILegacyPlugin | undefined {
        const found = pluginManager.getAll().find(p => p.hash === hash);
        return found ? legacy(found) : undefined;
    },

    getByPlatform(platform: string): ILegacyPlugin | undefined {
        const found = pluginManager.getByPlatform(platform);
        return found ? legacy(found) : undefined;
    },

    getByName(name: string): ILegacyPlugin | undefined {
        const found = pluginManager.getAll().find(p => p.platform === name);
        return found ? legacy(found) : undefined;
    },

    getByMedia(mediaItem: MediaBase): ILegacyPlugin | undefined {
        const found = pluginManager.getByMediaItem(mediaItem);
        return found ? legacy(found) : undefined;
    },

    getEnabledPlugins(): ILegacyPlugin[] {
        return sortPlugins(pluginManager.getAll().filter(p => pluginManager.isEnabled(p.platform))).map(legacy);
    },

    getSortedPlugins(): ILegacyPlugin[] {
        return sortPlugins(pluginManager.getAll()).map(legacy);
    },

    /** 旧代码靠这个判断某插件能否做某类事；能力 token 由上游 capabilities 派生 */
    getSortedPluginsWithAbility(ability: string): ILegacyPlugin[] {
        return sortPlugins(
            pluginManager.getAll().filter(p => {
                if (!pluginManager.isEnabled(p.platform)) return false;
                return hasPluginAbility(
                    ability,
                    p.supportedMethods as ReadonlySet<string>,
                );
            }),
        ).map(legacy);
    },

    /**
     * 旧 API：按能力拿可搜索插件。
     * type 语义与旧版一致：'music' 搜歌、'lyric' 搜歌词、'sheet' 搜远程歌单（上游归一为 playlist）。
     */
    getSearchablePlugins(type: string = 'music'): ILegacyPlugin[] {
        const normalized = type === 'sheet' ? 'playlist' : type;
        return sortPlugins(
            pluginManager.getAll().filter(p => {
                if (!pluginManager.isEnabled(p.platform)) return false;
                const methods = p.supportedMethods as ReadonlySet<string>;
                if (!methods.has('search')) return false;
                const types = p.supportedSearchTypes;
                if (!types || types.length === 0) return true;
                return (types as readonly string[]).includes(normalized);
            }),
        ).map(legacy);
    },

    getSortedSearchablePlugins(type: string = 'music'): ILegacyPlugin[] {
        return pluginManagerCompat.getSearchablePlugins(type);
    },

    /**
     * 按候选方法名调用插件能力，兼容两套协议：
     * FreeTune 旧插件（getRecommendSheetTags / getMusicSheetInfo …）与上游新协议（getRecommendPlaylistTags / getPlaylistInfo …）。
     * 都不可用或调用抛错时返回 fallback，调用方无需 try。
     */
    async callPluginMethod<T>(
        plugin: Plugin | ILegacyPlugin,
        methodNames: readonly string[],
        args: readonly unknown[],
        fallback: T,
    ): Promise<T> {
        const methods = plugin.methods as unknown as Record<
            string,
            ((...a: unknown[]) => unknown) | undefined
        >;
        for (const name of methodNames) {
            const fn = methods?.[name];
            if (typeof fn === 'function') {
                try {
                    const result = await fn.apply(methods, args as unknown[]);
                    return (result ?? fallback) as T;
                } catch {
                    return fallback;
                }
            }
        }
        return fallback;
    },

    /** 插件是否实现了候选方法之一（不调用） */
    hasPluginMethod(plugin: Plugin | ILegacyPlugin, methodNames: readonly string[]): boolean {
        const methods = plugin.methods as unknown as Record<string, unknown>;
        return methodNames.some(name => typeof methods?.[name] === 'function');
    },

    isEnabled(key: PluginKey | ILegacyPlugin): boolean {
        const raw = resolve(key);
        return raw ? pluginManager.isEnabled(raw.platform) : false;
    },

    setEnabled(key: PluginKey | ILegacyPlugin, enabled: boolean): void {
        const raw = resolve(key);
        if (raw) pluginManager.setEnabled(raw.platform, enabled);
    },

    /** 旧名 */
    setPluginEnabled(key: PluginKey | ILegacyPlugin, enabled: boolean): void {
        pluginManagerCompat.setEnabled(key, enabled);
    },

    // —— 安装 / 卸载 / 更新 ——
    /** 旧签名带第二个 config（notCheckVersion 等），上游无版本闸门，参数吸收掉即可 */
    async installPluginFromLocalFile(
        path: string,
        _config?: { notCheckVersion?: boolean; useExpoFs?: boolean },
    ): Promise<IInstallPluginResult> {
        try {
            const text = await readFile(path, 'utf8');
            const blocked = detectUnsupportedSource(text);
            if (blocked) {
                return { success: false, message: blocked, pluginUrl: path };
            }
            const result = await pluginManager.installFromSource(text, path);
            const legacy = toLegacyInstallResult(result, path);
            if (legacy.success && result?.ok && !result.skipped) {
                legacy.message = capabilitySummary(result.platform);
            }
            return legacy;
        } catch {
            const results = await pluginManager.installFromFile(path);
            return toLegacyInstallResult(results[0], path);
        }
    },

    /** 直接用源码安装（完整性校验后调用） */
    async installPluginFromSource(
        source: string,
        srcUrl?: string,
    ): Promise<IInstallPluginResult> {
        const result = await pluginManager.installFromSource(source, srcUrl);
        return toLegacyInstallResult(result, srcUrl ?? 'inline');
    },

    /** 回退到上一版 */
    async rollbackPluginToPrevious(platform: string): Promise<boolean> {
        return pluginManager.rollbackToPrevious(platform);
    },

    async installPluginFromUrl(
        url: string,
        _config?: { notCheckVersion?: boolean; useExpoFs?: boolean },
    ): Promise<IInstallPluginResult> {
        try {
            const res = await fetch(url);
            if (!res.ok) {
                const results = await pluginManager.installFromUrl(url);
                return toLegacyInstallResult(results[0], url);
            }
            const text = await res.text();
            const blocked = detectUnsupportedSource(text);
            if (blocked) {
                return { success: false, message: blocked, pluginUrl: url };
            }
            const result = await pluginManager.installFromSource(text, url);
            const legacy = toLegacyInstallResult(result, url);
            if (legacy.success && result?.ok && !result.skipped) {
                legacy.message = capabilitySummary(result.platform);
            }
            return legacy;
        } catch {
            const results = await pluginManager.installFromUrl(url);
            return toLegacyInstallResult(results[0], url);
        }
    },

    /** 旧 API：批量安装若干地址，返回与入参顺序一致的结果数组 */
    async installPluginsFromUrls(
        urls: readonly string[],
    ): Promise<IInstallPluginResult[]> {
        const out: IInstallPluginResult[] = [];
        for (const url of urls) {
            out.push(await pluginManagerCompat.installPluginFromUrl(url));
        }
        return out;
    },

    async uninstallPlugin(key: PluginKey | ILegacyPlugin): Promise<void> {
        const raw = resolve(key);
        if (raw) await pluginManager.uninstall(raw.platform);
    },

    async uninstallAllPlugins(): Promise<void> {
        await pluginManager.uninstallMany(pluginManager.getAll().map(p => p.platform));
    },

    async updatePlugin(key: PluginKey | ILegacyPlugin): Promise<IInstallPluginResult> {
        const raw = resolve(key);
        if (!raw) {
            return { success: false, message: '插件不存在' };
        }
        const result = await pluginManager.update(raw.platform);
        return toLegacyInstallResult(result, raw.platform);
    },

    async updateAll(): Promise<IInstallPluginResult[]> {
        const results = await pluginManager.updateAll();
        return results.map(r => toLegacyInstallResult(r));
    },

    /** 旧 API：保存插件展示顺序 */
    setPluginOrder(plugins: readonly (ILegacyPlugin | Plugin | string)[]): void {
        pluginManager.setOrder(
            plugins.map(p => (typeof p === 'string' ? p : p.platform)),
        );
        notifyOrder();
    },

    getPluginOrder(): string[] {
        return pluginManager.getOrder();
    },

    // —— 用户变量 / 别名 ——
    getUserVariables(key: PluginKey | ILegacyPlugin): Record<string, string> {
        const raw = resolve(key);
        return raw ? pluginManager.getUserVariables(raw.platform) : {};
    },

    setUserVariables(
        key: PluginKey | ILegacyPlugin,
        vars: Record<string, string>,
    ): void {
        const raw = resolve(key);
        if (raw) pluginManager.setUserVariables(raw.platform, vars);
    },

    getAlternative(key: PluginKey | ILegacyPlugin): string | null {
        const raw = resolve(key);
        return raw ? pluginManager.getAlternative(raw.platform) : null;
    },

    setAlternative(key: PluginKey | ILegacyPlugin, alt: string | null): void {
        const raw = resolve(key);
        if (raw) pluginManager.setAlternative(raw.platform, alt);
    },

    /**
     * 旧版「替代插件」是给同 platform 插件挑一个生效源，返回的是**插件展示名**；
     * 上游 getAlternative 存的是 platform，这里按展示名回查。
     */
    getAlternativePluginName(key: PluginKey | ILegacyPlugin): string | null {
        const alt = pluginManagerCompat.getAlternative(key);
        if (!alt) return null;
        const target = pluginManager.getByPlatform(alt);
        return target ? legacy(target).name : alt;
    },

    setAlternativePluginName(
        key: PluginKey | ILegacyPlugin,
        name: string | null,
    ): void {
        if (!name) {
            pluginManagerCompat.setAlternative(key, null);
            return;
        }
        const target = pluginManager.getAll().find(p => legacy(p).name === name);
        pluginManagerCompat.setAlternative(key, target ? target.platform : name);
    },
};

export default pluginManagerCompat;

/** 旧 hook：插件是否启用（key 支持 hash / platform / 旧视图） */
export function usePluginEnabled(key: PluginKey | ILegacyPlugin): boolean {
    const platform =
        typeof key === 'string' ? key : key.platform;
    return useUpstreamPluginEnabled(platform);
}

export { usePluginEnabled as usePluginEnabledCompat };

/** 上游 InstallResult → 旧 IInstallPluginResult */
/** 不认识的非标准源特征：装进来也只会是一个"空壳"，提前给出明确原因 */
function detectUnsupportedSource(source: string): string | undefined {
    const text = source.slice(0, 4000);
    if (/globalThis\.lx|\blx\.on\(|lx\.EVENT_NAMES|request\s*:\s*function/.test(text) && !/module\.exports\s*=/.test(text)) {
        return 'LX/落雪事件式源只提供取链，当前版本暂不支持直接导入';
    }
    return undefined;
}

/** 已装插件的能力摘要，导入成功后直接告诉用户"这个源能干什么" */
function capabilitySummary(platform: string): string {
    const plugin = pluginManager.getByPlatform(platform);
    if (!plugin) {
        return '';
    }
    const methods = plugin.methods as unknown as Record<string, unknown>;
    const pick = (key: string) => (typeof methods?.[key] === 'function');
    const parts: string[] = [];
    if (pick('search')) parts.push('搜索');
    if (pick('getTopLists')) parts.push('榜单');
    if (pick('getMediaSource')) parts.push('播放');
    if (pick('getLyric')) parts.push('歌词');
    if (pick('getMusicComments')) parts.push('评论');
    if (pick('getMusicMVs') || pick('getVideoUrl')) parts.push('MV');
    if (pick('getAlbumInfo')) parts.push('专辑');
    if (pick('getMusicSheetInfo') || pick('getRecommendSheetsByTag')) parts.push('歌单');
    const missing: string[] = [];
    if (!pick('search')) missing.push('搜索');
    if (!pick('getMediaSource')) missing.push('播放');
    return `能力：${parts.join('/') || '无'}${missing.length ? `（缺 ${missing.join('/')}）` : ''}`;
}

function toLegacyInstallResult(
    result: InstallResult | undefined,
    pluginUrl?: string,
): IInstallPluginResult {
    if (!result) {
        return { success: false, message: '没有拿到安装结果', pluginUrl };
    }
    if (result.ok) {
        return {
            success: true,
            pluginName: result.platform,
            pluginUrl,
        };
    }
    return {
        success: false,
        message: installFailureText(result.reason),
        pluginUrl,
    };
}

const INSTALL_FAILURE_TEXT: Record<string, string> = {
    network: '网络请求失败',
    olderVersion: '插件版本更低，已跳过',
    versionMismatch: '插件与当前 App 版本不兼容',
    parseError: '插件源码无法解析',
    invalid: '插件格式不合法',
    notPluginSource: '该地址返回的不是插件源码',
};

function installFailureText(reason: string): string {
    return INSTALL_FAILURE_TEXT[reason] ?? reason;
}

/** 排序变更的本地订阅（上游 setOrder 只写 meta，不触发 plugins atom） */
const orderListeners = new Set<() => void>();
function subscribeOrder(cb: () => void): () => void {
    orderListeners.add(cb);
    return () => {
        orderListeners.delete(cb);
    };
}
function notifyOrder(): void {
    orderListeners.forEach(cb => cb());
}

/** 旧 hook：按用户顺序的全量插件列表 */
export function useSortedPlugins(): ILegacyPlugin[] {
    const plugins = useUpstreamPlugins();
    const [, force] = useReducer((x: number) => x + 1, 0);
    useEffect(() => subscribeOrder(force), []);
    return useMemo(() => {
        const order = pluginManager.getOrder();
        const rank = new Map(order.map((platform, i) => [platform, i]));
        return [...plugins]
            .sort(
                (a, b) =>
                    (rank.get(a.platform) ?? Number.MAX_SAFE_INTEGER) -
                    (rank.get(b.platform) ?? Number.MAX_SAFE_INTEGER),
            )
            .map(legacy);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游刻意用该值触发重算，删除会改变刷新时机
    }, [plugins, force]);
}
