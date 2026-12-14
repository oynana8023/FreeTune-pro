/**
 * FreeTune 表层兼容层：appConfig
 *
 * 旧：`appConfig.getConfig(key)` / `setConfig(key, v)`，配置 schema 在 FreeTune 自己的 types 里。
 * 上游：`config.get(key)` / `config.set(key, v)`，schema 在 `@/core/config/types`。
 *
 * 三个层次，从高到低：
 *   1. KEY_ALIAS —— 旧 key 与上游同名不同名的，双向映射到上游真源（设置项不能静默丢失）
 *   2. 同名直通   —— 上游 schema 里本来就有的 key（basic.* / lyric.fontSize / webdav.* …）
 *   3. overlay   —— 上游 schema 里**没有**的旧 key（桌面歌词样式、主题、调试开关…），
 *                  落在我们自己的 MMKV（`FreeTune.legacyConfig`），读写自洽、可持久化
 *
 * 注意：早期实现把第 3 层直接丢弃（返回 null 了事），导致「通知栏歌词键点了没反应」
 * 「设置改完重启回默认」。未知 key 必须落盘，不能丢。
 */
import { useEffect, useState } from 'react';

import { config } from '@/core/config';
import { configDefaults } from '@/core/config/types';
import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';

import type { ConfigKey, ConfigSchema } from '@/core/config/types';
import type {
    AppConfigPropertyKey,
    IAppConfigProperties,
} from '@ft/types/core/config';

/**
 * 旧扁平 key → 上游点分 key。
 * 只登记已确认语义一致的项，宁缺勿错——错的映射会让用户设置静默丢失。
 */
const KEY_ALIAS: Record<string, ConfigKey> = {
    // 首页 / 播放
    defaultPlayQuality: 'basic.defaultPlayQuality',
    maxCacheSize: 'basic.maxCacheSize',
    maxHistoryLen: 'basic.maxHistoryLen',
    autoPlayWhenAppStart: 'basic.autoPlayWhenAppStart',
    // 歌词
    lyricFontSize: 'lyric.fontSize',
    autoSearchLyric: 'lyric.autoSearchLyric',
    // 下载
    downloadPath: 'basic.downloadPath',
    maxDownload: 'basic.maxDownload',
    defaultDownloadQuality: 'basic.defaultDownloadQuality',

    // 悬浮歌词（lyric.showStatusBarLyric / lyric.desktop*）**故意不映射**到上游 floatingLyric.*：
    // FreeTune 的悬浮窗走自有原生实现（@ft/native/lyricUtil + desktopLyricBridge），
    // 上游 floatingLyric 是另一套原生窗口。映射会让两个窗口同开，故这些 key 落到 overlay 自持。
};

/** 上游 schema 外的旧 key 落点（store id 是持久化契约，勿改） */
const legacyStore = getOrCreateMMKV('FreeTune.legacyConfig');

/**
 * overlay key 的缺省值：没存过就等于这个值。
 * theme.followSystem 默认 true —— 首次安装就跟随系统深浅色，深色模式下不再白屏刺眼；
 * 用户在「主题设置」里关掉就落成 false（存了就优先生效）。
 */
const OVERLAY_DEFAULTS: Record<string, unknown> = {
    "theme.followSystem": true,
};

/** overlay 变更的本地订阅者（上游 config.subscribe 只看得到自己的 store） */
const overlayListeners = new Set<() => void>();

function notifyOverlay(): void {
    overlayListeners.forEach(listener => {
        try {
            listener();
        } catch {
            // 单个订阅者出错不影响其它订阅者与写入结果
        }
    });
}

/** 上游 schema 是否真认识这个 key：查默认值表，避免 get 的默认回落把未知 key 当成已知 */
function isUpstreamKey(key: string): key is ConfigKey {
    return Object.prototype.hasOwnProperty.call(configDefaults, key);
}

function resolveKey(key: string): ConfigKey | null {
    const alias = KEY_ALIAS[key];
    if (alias) return alias;
    return isUpstreamKey(key) ? key : null;
}

const appConfigCompat = {
    getConfig<T = unknown>(key: string): T | undefined {
        const k = resolveKey(key);
        if (k) return config.get(k) as T | undefined;
        const stored = getObject<T>(legacyStore, key);
        if (stored !== undefined) return stored;
        return OVERLAY_DEFAULTS[key] as T | undefined;
    },

    setConfig<K extends string>(key: K, value: unknown): void {
        const k = resolveKey(key);
        if (k) {
            config.set(k, value as ConfigSchema[ConfigKey]);
            return;
        }
        setObject(legacyStore, key, value);
        notifyOverlay();
    },

    /** 旧 setup */
    async setup(): Promise<void> {
        // 上游 config 构造即就绪，持久化对账在 bootstrap 里跑
    },

    /** 订阅若干 key：上游 key 走上游订阅，overlay key 走本地通知 */
    subscribe(keys: string[], cb: () => void): () => void {
        const upstream = keys
            .map(resolveKey)
            .filter((k): k is ConfigKey => !!k);
        const hasOverlay = keys.some(key => !resolveKey(key));

        const unsubUpstream = upstream.length ? config.subscribe(upstream, cb) : () => {};
        const overlayCb = () => cb();
        if (hasOverlay) overlayListeners.add(overlayCb);

        return () => {
            unsubUpstream();
            if (hasOverlay) overlayListeners.delete(overlayCb);
        };
    },
};

export default appConfigCompat;

/** 旧签名 useAppConfig(key)：两类 key 都能触发重渲染，设置页才不会「点了不动」 */
export function useAppConfig<K extends AppConfigPropertyKey>(
    key: K,
): IAppConfigProperties[K] | undefined;
export function useAppConfig<T = unknown>(key: string): T | undefined;
export function useAppConfig<T = unknown>(key: string): T | undefined {
    const [value, setValue] = useState<T | undefined>(() => appConfigCompat.getConfig<T>(key));

    useEffect(() => {
        const read = () => setValue(appConfigCompat.getConfig<T>(key));
        read();
        return appConfigCompat.subscribe([key], read);
    }, [key]);

    return value;
}
