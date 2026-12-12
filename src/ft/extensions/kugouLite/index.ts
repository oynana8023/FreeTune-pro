/**
 * 酷狗概念版扩展：卸载 / 登录态写回插件变量
 *
 * 空壳原则：主程序既不带源码，也不带任何预置下载地址。安装一律走
 * 「用户自己导入（本地 .js / zip 或自己贴仓库地址）」，这里只负责卸载与登录态回推。
 */

import pluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import { EXTENSION_PLATFORM, cookieString, readCookie } from './api';


export { EXTENSION_PLATFORM };

/** 插件对外版本；仅用于展示，不再驱动任何自动下载 */
export const EXTENSION_VERSION = "3.2.0";

export function isExtensionInstalled(plugins: { platform?: string }[]): boolean {
    return plugins.some(plugin => plugin.platform === EXTENSION_PLATFORM);
}

/** 挂在设置页上的响应式判断：插件列表变了立刻重渲染 */
export function useExtensionInstalled(): boolean {
    const plugins = useSortedPlugins();
    return isExtensionInstalled(plugins);
}

/** 把 Cookie 写进插件变量（插件每次请求都从 env.userVariables.cookie 读） */
export function pushCookieToPlugin(): void {
    // 这里同样不能用字符串：setUserVariables("kugou-lite") 会被当成 hash 查，
    // 查不到就静默跳过 —— 登录成功了但插件一直拿不到 token，于是整片功能都是游客态。
    const target = pluginManager.getByPlatform(EXTENSION_PLATFORM);
    if (!target) {
        return;
    }
    pluginManager.setUserVariables(target, {
        cookie: cookieString(readCookie()),
    });
}
