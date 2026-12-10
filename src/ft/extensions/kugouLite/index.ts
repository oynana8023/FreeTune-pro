/**
 * 酷狗概念版扩展包：安装 / 卸载 / 登录态写回插件变量
 *
 * 主程序默认不带这个音源；用户在「设置 → 扩展包」里点下载才装（装的是一个 kugou-lite 插件），
 * 卸载时把插件源码、登录 Cookie、设备指纹一并清掉，回到“没有这个扩展”的状态。
 */
import pluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import {
    EXTENSION_PLATFORM,
    EXTENSION_SOURCE_URLS,
    clearCookie,
    cookieString,
    readCookie,
} from './api';

export { EXTENSION_PLATFORM };

export function isExtensionInstalled(plugins: { platform?: string }[]): boolean {
    return plugins.some(plugin => plugin.platform === EXTENSION_PLATFORM);
}

/** 挂在设置页上的响应式判断：插件列表变了立刻重渲染 */
export function useExtensionInstalled(): boolean {
    const plugins = useSortedPlugins();
    return isExtensionInstalled(plugins);
}

export async function installExtension(): Promise<{ message: string }> {
    let lastError = '';
    for (const url of EXTENSION_SOURCE_URLS) {
        try {
            const result = await pluginManager.installPluginFromUrl(url);
            if (result.success) {
                return {
                    message: result.message || '扩展包安装成功',
                };
            }
            lastError = result.message || '';
        } catch (error) {
            lastError = (error as Error).message;
        }
    }
    throw new Error(lastError || '扩展包下载失败，请检查网络后重试');
}

export async function uninstallExtension(): Promise<void> {
    try {
        await pluginManager.uninstallPlugin(EXTENSION_PLATFORM);
    } finally {
        clearCookie();
    }
}

/** 把 Cookie 写进插件变量（插件每次请求都从 env.userVariables.cookie 读） */
export function pushCookieToPlugin(): void {
    pluginManager.setUserVariables(EXTENSION_PLATFORM, {
        cookie: cookieString(readCookie()),
    });
}
