/**
 * 通用扩展包安装 / 卸载
 *
 * 规则（用户口径）：主程序是空壳，扩展包由这里从网络下载安装；
 * 卸载时把插件源码、插件变量（Cookie/token/设备指纹）一起清掉，不留任何痕迹。
 */
import pluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import { pushCookieToPlugin } from './kugouLite';
import { clearCookie as clearKugouCookie, readCookie } from './kugouLite/api';
import { EXTENSION_PACKAGES, ExtensionPackage } from './registry';

export function isPackageInstalled(plugins: { platform?: string }[], platform: string): boolean {
    return plugins.some(plugin => plugin.platform === platform);
}

export function usePackageInstalled(platform: string): boolean {
    const plugins = useSortedPlugins();
    return isPackageInstalled(plugins, platform);
}

export async function installPackage(pkg: ExtensionPackage): Promise<{ message: string }> {
    let lastError = '';
    for (const url of pkg.urls) {
        try {
            const result = await pluginManager.installPluginFromUrl(url);
            if (!result.success) {
                lastError = result.message || '';
                continue;
            }
            const installed = pluginManager.getByPlatform(pkg.platform);
            if (String(installed?.version || '') === pkg.version) {
                // 重装会清空插件变量：把本机已存的登录态立刻补回去
                if (pkg.platform === 'kugou-lite' && readCookie()?.token) {
                    pushCookieToPlugin();
                }
                return { message: `${pkg.name} 安装成功` };
            }
            lastError = `拿到的版本是 ${installed?.version || '未知'}，不是 ${pkg.version}`;
            await uninstallPackage(pkg).catch(() => undefined);
        } catch (error) {
            lastError = (error as Error).message;
        }
    }
    throw new Error(lastError || `${pkg.name} 下载失败，请检查网络后重试`);
}

export async function uninstallPackage(pkg: ExtensionPackage): Promise<void> {
    const target = pluginManager.getByPlatform(pkg.platform);
    if (target) {
        await pluginManager.uninstallPlugin(target);
    }
    // 插件变量（登录 Cookie、token、设备指纹）随之清空
    try {
        await pluginManager.setUserVariables(pkg.platform, {});
    } catch {
        // 忽略：插件实体已删除时可能没有变量可清
    }
    if (pkg.platform === 'kugou-lite') {
        try {
        await clearKugouCookie();
    } catch {
        // 忽略
    }
    }
}

/** 所有已安装包的插件实体，用于首页能力计算 */
export function installedPackages(plugins: { platform?: string }[]): ExtensionPackage[] {
    return EXTENSION_PACKAGES.filter(pkg => isPackageInstalled(plugins, pkg.platform));
}
