/**
 * 扩展方法（非 MusicFree 协议，只有部分音源实现）：
 * 取编译后的 definition 直接调用，不做 normalize；
 * 音源没实现时返回 null，调用方据此隐藏入口。
 */
async function callExtension<T = unknown>(
    ctx: MethodContext,
    name: string,
    args: unknown[],
): Promise<T | null> {
    await ctx.ensureLoaded();
    const def = ctx.getDefinition() as Record<string, unknown> | undefined;
    const fn = def?.[name];
    if (typeof fn !== 'function') {
        return null;
    }
    const startedAt = Date.now();
    try {
        const result = (await fn.apply(def, args)) ?? null;
        ctx.diagnostics.notePluginCall({
            plugin: ctx.platform,
            method: name,
            durationMs: Date.now() - startedAt,
        });
        return result;
    } catch (error) {
        ctx.diagnostics.notePluginCall({
            plugin: ctx.platform,
            method: name,
            durationMs: Date.now() - startedAt,
            error,
        });
        return null;
    }
}

/**
 * 方法调用归口：PluginImpl 与 localPlugin 共用的类型化门面
 * 单方法 = ensureLoaded() → 取 definition 方法（无则回退 deprecated 旧名）→ normalizeArgs → 调用 → normalizeResult / defaultResult
 * 只做规范化；缓存·重试·mediaMeta·本地歌词包在归口外（core/player·lyric·mediaMeta）
 */
import {
    deprecatedMethodFallbacks,
    methodNormalizers,
    type MethodNormalizer,
    type NormalizedMethodName,
} from './normalizer';

import type { PluginExtensions, PluginMethods } from './types';
import type { DiagnosticsPort, PluginDefinition } from '@/types';

/** 归口运行期上下文（PluginImpl / localPlugin 各自装配） */
export interface MethodContext {
    /** owning 插件身份（结果 platform 盖章用） */
    platform: string;
    /** 插件声明的搜索类型（search 出站 sheet↔playlist wire 用） */
    supportedSearchTypes?: readonly string[];
    /** 取已编译 definition（未编译返 undefined） */
    getDefinition(): PluginDefinition | undefined;
    /** 触发懒编译（幂等） */
    ensureLoaded(): Promise<void>;
    /** 插件调用诊断端口 */
    diagnostics: DiagnosticsPort;
}

type PluginFn = (...args: unknown[]) => unknown;

/** 解析实际调用的插件函数：优先规范名，缺失则回退 deprecated 旧名 */
function resolveFn(
    def: PluginDefinition | undefined,
    method: NormalizedMethodName,
): PluginFn | undefined {
    const record = def as Record<string, unknown> | undefined;
    const direct = record?.[method];
    if (typeof direct === 'function') {
        return direct as PluginFn;
    }
    const fallback = (
        deprecatedMethodFallbacks as Partial<Record<string, string>>
    )[method];
    const deprecated = fallback ? record?.[fallback] : undefined;
    return typeof deprecated === 'function'
        ? (deprecated as PluginFn)
        : undefined;
}

/** 归口单次调用：懒编译 → 解析函数 → 出站整形 → 调用 → 入站整形 / 兜底 */
async function callPluginMethod<R>(
    ctx: MethodContext,
    method: NormalizedMethodName,
    args: unknown[],
): Promise<R> {
    await ctx.ensureLoaded();
    const def = ctx.getDefinition();
    // 运行时 method 是 union key，索引得到强类型 union——擦除为消费视图后统一 dispatch
    // extension 方法（MV / 歌手 / 新碟等）未在 normalizer 注册，spec 缺省时原样透传，
    // 不能再访问 spec.defaultResult/normalizeArgs，否则 undefined 取值直接崩
    const spec = methodNormalizers[method] as MethodNormalizer | undefined;
    const fn = resolveFn(def, method);
    if (!fn) {
        return (spec?.defaultResult() ?? undefined) as R;
    }
    const finalArgs =
        spec?.normalizeArgs?.(args, {
            supportedSearchTypes: ctx.supportedSearchTypes,
        }) ?? args;
    if (__DEV__) {
        console.warn(
            '[plugin] calling method:',
            ctx.platform,
            method,
            'with args:',
            finalArgs,
        );
    }
    const startedAt = Date.now();
    try {
        const raw = (await fn.apply(def, finalArgs)) ?? spec?.defaultResult();
        const result = (
            spec?.normalizeResult
                ? spec.normalizeResult(raw, ctx.platform)
                : raw
        ) as R;
        ctx.diagnostics.notePluginCall({
            plugin: ctx.platform,
            method,
            durationMs: Date.now() - startedAt,
        });
        return result;
    } catch (error) {
        ctx.diagnostics.notePluginCall({
            plugin: ctx.platform,
            method,
            durationMs: Date.now() - startedAt,
            error,
        });
        throw error;
    }
}

/** 装配类型化方法门面：外部调用点拿到 PluginMethods 的完整类型，归口内部统一走 callPluginMethod */
/**
 * 扩展方法面：登录四方法 / 微信登录三方法 / 签到 / 账号信息 + MV / 写真
 *
 * 真机错案根因：这些方法以前没挂到任何可调用面上，账号页只能用
 * `typeof methods.loginQrCreate` 判断，而 `methods` 里根本没有这个键 →
 * 任何插件都被判成「没有登录能力」，提示「装了插件也登不上」。
 */
export function buildExtensions(ctx: MethodContext): PluginExtensions {
    return {
        getMusicMVs: (item, page = 1) =>
            callExtension(ctx, 'getMusicMVs', [item, page]),
        getVideoUrl: (item, quality = 'high') =>
            callExtension(ctx, 'getVideoUrl', [item, quality]),
        getArtistImages: (item, page = 1) =>
            callExtension(ctx, 'getArtistImages', [item, page]),
        getMvList: (page, keyword) =>
            callExtension(ctx, 'getMvList', [page, keyword]),
        getArtistList: (page, options) =>
            callExtension(ctx, 'getArtistList', [page, options]),
        getNewAlbums: page => callExtension(ctx, 'getNewAlbums', [page]),
        getAuthStatus: () => callExtension(ctx, 'getAuthStatus', []),
        loginQrCreate: () => callExtension(ctx, 'loginQrCreate', []),
        loginQrPoll: key => callExtension(ctx, 'loginQrPoll', [key]),
        loginWxCreate: () => callExtension(ctx, 'loginWxCreate', []),
        loginWxPoll: uuid => callExtension(ctx, 'loginWxPoll', [uuid]),
        loginByWx: code => callExtension(ctx, 'loginByWx', [code]),
        logout: async () => {
            await callExtension(ctx, 'logout', []);
        },
        checkIn: (force?: boolean) => callExtension(ctx, 'checkIn', [force]),
        getAccountInfo: () => callExtension(ctx, 'getAccountInfo', []),
    };
}

export function buildMethods(ctx: MethodContext): PluginMethods {
    return {
        search: (query, page, type) =>
            callPluginMethod(ctx, 'search', [query, page, type]),
        getMediaSource: (item, quality) =>
            callPluginMethod(ctx, 'getMediaSource', [item, quality]),
        getMusicInfo: item => callPluginMethod(ctx, 'getMusicInfo', [item]),
        getLyric: item => callPluginMethod(ctx, 'getLyric', [item]),
        getAlbumInfo: (item, page) =>
            callPluginMethod(ctx, 'getAlbumInfo', [item, page]),
        getArtistWorks: (item, page, type) =>
            callPluginMethod(ctx, 'getArtistWorks', [item, page, type]),
        getPlaylistInfo: (item, page) =>
            callPluginMethod(ctx, 'getPlaylistInfo', [item, page]),
        getTopLists: () => callPluginMethod(ctx, 'getTopLists', []),
        getTopListDetail: (item, page) =>
            callPluginMethod(ctx, 'getTopListDetail', [item, page]),
        getRecommendPlaylistTags: () =>
            callPluginMethod(ctx, 'getRecommendPlaylistTags', []),
        getRecommendPlaylistsByTag: (tag, page) =>
            callPluginMethod(ctx, 'getRecommendPlaylistsByTag', [tag, page]),
        getMusicComments: (item, page) =>
            callPluginMethod(ctx, 'getMusicComments', [item, page]),
        importMusicItem: urlLike =>
            callPluginMethod(ctx, 'importMusicItem', [urlLike]),
        importPlaylist: urlLike =>
            callPluginMethod(ctx, 'importPlaylist', [urlLike]),
        // 音源扩展方法（MV / 写真）：夏风插件提供，老插件没有则返回 null
        getMusicMVs: (item, page = 1) =>
            callExtension(ctx, 'getMusicMVs', [item, page]),
        getVideoUrl: (item, quality = 'high') =>
            callExtension(ctx, 'getVideoUrl', [item, quality]),
        getArtistImages: (item, page = 1) =>
            callExtension(ctx, 'getArtistImages', [item, page]),
        getMvList: (page, keyword) =>
            callExtension(ctx, 'getMvList', [page, keyword]),
        getArtistList: (page, options) =>
            callExtension(ctx, 'getArtistList', [page, options]),
        getNewAlbums: page => callExtension(ctx, 'getNewAlbums', [page]),
    };
}
