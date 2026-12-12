/**
 * 扩展包状态与卸载
 *
 * 空壳原则：这里不再有任何「从网络下载预置包」的逻辑，
 * 安装统一走插件页的用户导入（本地文件 / zip / 用户自己的仓库地址）。
 * 卸载时把插件源码、插件变量（Cookie/token/设备指纹）一起清掉，不留任何痕迹。
 */
import pluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import { clearCookie as clearKugouCookie } from './kugouLite/api';
import { EXTENSION_PACKAGES, ExtensionPackage } from './registry';

export function isPackageInstalled(
    plugins: { platform?: string }[],
    platform: string,
): boolean {
    return plugins.some(plugin => plugin.platform === platform);
}

export function usePackageInstalled(platform: string): boolean {
    const plugins = useSortedPlugins();
    return isPackageInstalled(plugins, platform);
}

/** 回退到上一版（watchdog 在插件连续失败时调用） */
export async function rollbackPackage(platform: string): Promise<boolean> {
    try {
        return await pluginManager.rollbackPluginToPrevious(platform);
    } catch {
        return false;
    }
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
export function installedPackages(
    plugins: { platform?: string }[],
): ExtensionPackage[] {
    return EXTENSION_PACKAGES.filter(pkg =>
        isPackageInstalled(plugins, pkg.platform),
    );
}
