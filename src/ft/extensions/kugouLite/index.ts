/**
 * 酷狗概念版扩展包：安装 / 卸载 / 登录态写回插件变量
 *
 * 主程序默认不带这个音源；用户在「设置 → 扩展包」里点下载才装（装的是一个 kugou-lite 插件），
 * 卸载时把插件源码、登录 Cookie、设备指纹一并清掉，回到“没有这个扩展”的状态。
 */
import { DocumentDirectoryPath, writeFile } from '@dr.pogodin/react-native-fs';

import pluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import {
    EXTENSION_PLATFORM,
    EXTENSION_SOURCE_URLS,
    clearCookie,
    cookieString,
    readCookie,
} from './api';
import { BUNDLED_PLUGIN_SOURCE } from './bundled';


export { EXTENSION_PLATFORM };

/** 扩展包自身版本；低于这个版本会静默重装一次，保证老用户拿到修好的插件 */
export const EXTENSION_VERSION = '1.0.5';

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
            if (!result.success) {
                lastError = result.message || '';
                continue;
            }
            // 装完核对版本：CDN 缓存可能吐旧文件，旧版本等于没修，换下一个源重试
            const installed = pluginManager.getByPlatform(EXTENSION_PLATFORM);
            if (String(installed?.version || '') === EXTENSION_VERSION) {
                return { message: result.message || '扩展包安装成功' };
            }
            lastError = `拿到的插件版本是 ${installed?.version || '未知'}，不是 ${EXTENSION_VERSION}`;
            await uninstallExtension().catch(() => undefined);
        } catch (error) {
            lastError = (error as Error).message;
        }
    }
    // 网络源全部失败（国内网络/模拟器常见）→ 从安装包内置的插件源码装，保证能装上
    try {
        const localPath = `${DocumentDirectoryPath}/kugou-lite-bundled.js`;
        await writeFile(localPath, BUNDLED_PLUGIN_SOURCE, 'utf8');
        const local = await pluginManager.installPluginFromLocalFile(localPath);
        const installed = pluginManager.getByPlatform(EXTENSION_PLATFORM);
        if (local.success && String(installed?.version || '') === EXTENSION_VERSION) {
            return { message: '已使用安装包内置插件，扩展包安装成功' };
        }
        lastError = local.message || lastError;
    } catch (error) {
        lastError = `${lastError}；内置插件兜底也失败：${(error as Error).message}`;
    }
    throw new Error(lastError || '扩展包下载失败，请检查网络后重试');
}

/** 卸载扩展：插件文件 + 登录凭据一起清掉 */
export async function uninstallExtension(): Promise<void> {
    try {
        // 旧接口传字符串会被当成 hash 去查，hash 是内容哈希、不是 platform，
        // 永远查不到 → 卸载成了空操作。这里按 platform 取实体再卸载。
        const target = pluginManager.getByPlatform(EXTENSION_PLATFORM);
        if (!target) {
            return;
        }
        await pluginManager.uninstallPlugin(target);
        if (pluginManager.getByPlatform(EXTENSION_PLATFORM)) {
            throw new Error('插件还在，卸载未完成，请重试');
        }
    } finally {
        clearCookie();
    }
}

/** 插件版本落后就静默重装（CDN 换源/修 bug 后老安装能自愈） */
export async function ensureExtensionFresh(): Promise<void> {
    const target = pluginManager.getByPlatform(EXTENSION_PLATFORM);
    if (!target) {
        return;
    }
    if (String(target.version || '') === EXTENSION_VERSION) {
        return;
    }
    await installExtension().catch(() => undefined);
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
