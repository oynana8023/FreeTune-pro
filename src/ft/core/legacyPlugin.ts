/**
 * 插件「旧视图」适配。
 *
 * 上游 Plugin 是纯引擎实体（platform/hash/version/srcUrl/supportedMethods/methods/state），
 * 没有 name / instance / primaryKey / hints —— 这些是我们旧表层 UI 直接读的字段。
 * 这里把上游 Plugin 投影成旧形状，**只读投影、不复制状态**：methods / 开关仍走上游。
 */
import type { Plugin, PluginMethods } from '@/core/plugin';

/** 旧插件（FreeTune 生态）表达「导入歌单」的方法名（与 compat/pluginManager 同源，避免循环依赖此处本地声明） */
const LEGACY_IMPORT_METHODS = [
    'importMusicSheet',
    'importPlaylist',
    'importMusicItem',
] as const;

/** 旧版插件实例里 UI 会读到的字段 */
export interface ILegacyPluginInstance {
    hash: string;
    platform: string;
    name: string;
    version?: string;
    author?: string;
    description?: string;
    srcUrl?: string;
    supportedMethods: Set<string>;
    /** 默认搜索类型（旧字段，退回声明列表首项） */
    defaultSearchType?: string;
    /** 声明支持的搜索类型 */
    supportedSearchTypes?: readonly string[];
    userVariables?: readonly unknown[];
    /** 旧版导入提示（getMediaSource 之外的 importMusicItem/importMusicSheet 提示文案） */
    hints?: Record<string, string | undefined>;
}

export interface ILegacyPlugin {
    hash: string;
    platform: string;
    name: string;
    version?: string;
    author?: string;
    description?: string;
    srcUrl?: string;
    /** 是否启用（快照值；界面要实时刷新请配 usePluginEnabled） */
    enabled: boolean;
    /** 媒体主键字段（上游统一为 id 体系） */
    primaryKey: string[];
    /** 支持的方法集合（已把上游 importPlaylist/importMusicItem 补成旧名 importMusicSheet） */
    supportedMethods: Set<string>;
    userVariables?: readonly unknown[];
    instance: ILegacyPluginInstance;
    /** 协议扩展面（登录 / 签到 / MV）：存在性看 supportedMethods，别 typeof */
    ext?: Record<string, any>;
    /** 引擎原始方法集，直通上游 */
    methods: PluginMethods;
    /** 上游实体，需要交给引擎的地方用它 */
    raw: Plugin;
}

/** 从上游 Plugin 的声明里取展示名：编译后有 definition.name，否则退回 platform（上游约定 platform 即插件名） */
export function pluginDisplayName(plugin: Plugin): string {
    const definitionName = (plugin.definition as { name?: string } | undefined)
        ?.name;
    return definitionName || plugin.platform;
}

export function toLegacyPlugin(plugin: Plugin): ILegacyPlugin {
    const supported = new Set<string>(plugin.supportedMethods as Set<string>);
    // 旧 UI 用 importMusicSheet 判断「能导入歌单」，上游拆成 importPlaylist / importMusicItem
    if (
        !supported.has('importMusicSheet') &&
        LEGACY_IMPORT_METHODS.some(m => supported.has(m))
    ) {
        supported.add('importMusicSheet');
    }
    const definition = plugin.definition as
        | { name?: string; hints?: Record<string, string | undefined> }
        | undefined;
    const name = pluginDisplayName(plugin);
    return {
        hash: plugin.hash,
        platform: plugin.platform,
        name,
        version: plugin.version,
        author: plugin.author,
        description: plugin.description,
        srcUrl: plugin.srcUrl,
        enabled: true,
        primaryKey: ['id'],
        supportedMethods: supported,
        userVariables: plugin.userVariables,
        instance: {
            hash: plugin.hash,
            platform: plugin.platform,
            name,
            version: plugin.version,
            author: plugin.author,
            description: plugin.description,
            srcUrl: plugin.srcUrl,
            supportedMethods: supported,
            defaultSearchType: plugin.supportedSearchTypes?.[0],
            supportedSearchTypes: plugin.supportedSearchTypes as
                | readonly string[]
                | undefined,
            userVariables: plugin.userVariables,
            hints: definition?.hints,
        },
        methods: plugin.methods,
        ext: plugin.ext as unknown as Record<string, any>,
        raw: plugin,
    };
}

/** 插件身份键：接受旧视图 / 上游实体 / hash / platform 字符串 */
export type PluginKey =
    | string
    | Pick<ILegacyPlugin, 'hash' | 'platform'>
    | Pick<Plugin, 'hash' | 'platform'>;

export function pluginKeyOf(key: PluginKey): {
    hash?: string;
    platform?: string;
} {
    if (typeof key === 'string') {
        return { hash: key, platform: key };
    }
    return { hash: key.hash, platform: key.platform };
}

/** 取出上游实体（若已是上游实体直接返回） */
export function toRawPlugin(
    key: PluginKey | ILegacyPlugin,
    lookup: (hash: string) => Plugin | undefined,
): Plugin | undefined {
    if (typeof key !== 'string' && 'raw' in key) {
        return key.raw;
    }
    const { hash } = pluginKeyOf(key as PluginKey);
    return hash ? lookup(hash) : undefined;
}
