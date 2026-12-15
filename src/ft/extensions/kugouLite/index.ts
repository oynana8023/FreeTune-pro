/**
 * 酷狗概念版扩展：卸载 / 登录态写回插件变量
 *
 * 空壳原则：主程序既不带源码，也不带任何预置下载地址。安装一律走
 * 「用户自己导入（本地 .js / zip 或自己贴仓库地址）」，这里只负责卸载与登录态回推。
 */

import pluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import {
    EXTENSION_PLATFORM,
    EXTENSION_PLATFORM_ALIASES,
    cookieString,
    readCookie,
} from './api';


export { EXTENSION_PLATFORM };

/** 插件对外版本；仅用于展示，不再驱动任何自动下载 */
export const EXTENSION_VERSION = "3.2.0";

export function isExtensionInstalled(plugins: { platform?: string }[]): boolean {
    return plugins.some(plugin =>
        (EXTENSION_PLATFORM_ALIASES as readonly string[]).includes(
            plugin.platform ?? '',
        ),
    );
}

/** 账号页要往哪个已装插件写变量：先认标准名，再认别名（账号页「同步登录态」也走这条，别再写死 kugou-lite） */
export function resolveInstalledPlatform(): string | null {
    for (const platform of EXTENSION_PLATFORM_ALIASES) {
        if (pluginManager.getByPlatform(platform)) {
            return platform;
        }
    }
    // 名字不受限：任何声明了 cookie 变量的插件都该收到登录态
    const candidates = pluginManager
        .getSortedPlugins()
        .filter(plugin => plugin.enabled);
    for (const plugin of candidates) {
        const vars = (plugin.instance.userVariables ?? []) as Array<{
            key: string;
        }>;
        if (vars.some(variable => variable.key === "cookie")) {
            return plugin.instance.platform;
        }
    }
    return null;
}

/** 挂在设置页上的响应式判断：插件列表变了立刻重渲染 */
export function useExtensionInstalled(): boolean {
    const plugins = useSortedPlugins();
    return isExtensionInstalled(plugins);
}

/** 把 Cookie 写进插件变量（插件每次请求都从 env.userVariables.cookie 读） */
export function pushCookieToPlugin(): string[] {
    // 这里同样不能用字符串：setUserVariables("kugou-lite") 会被当成 hash 查，
    // 查不到就静默跳过 —— 登录成功了但插件一直拿不到 token，于是整片功能都是游客态。
    const cookie = cookieString(readCookie());
    if (!cookie) {
        return [];
    }
    // 不能只推「解析出来的那一个」：同一台机上常同时装着 kugou-lite 与 kg-lite，
    // 歌单里的曲子可能来自其中任意一个；只推一个就会出现「登录了，但这一侧的曲子照样 51002」。
    const pushed: string[] = [];
    for (const plugin of pluginManager.getSortedPlugins()) {
        const platform = plugin.instance.platform;
        if (!platform || !plugin.enabled) {
            continue;
        }
        const declared = ((plugin.instance.userVariables ?? []) as unknown[]).some(
            variable => (variable as { key?: string })?.key === "cookie",
        );
        const family =
            (EXTENSION_PLATFORM_ALIASES as readonly string[]).includes(platform) ||
            /^kg-/i.test(platform) ||
            /kugou/i.test(platform);
        if (!declared && !family) {
            continue;
        }
        pluginManager.setUserVariables(plugin.instance, { cookie });
        pushed.push(platform);
    }
    return pushed;
}
