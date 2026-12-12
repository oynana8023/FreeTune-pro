/**
 * 通用扩展包安装 / 卸载
 *
 * 规则（用户口径）：主程序是空壳，扩展包由这里从网络下载安装；
 * 卸载时把插件源码、插件变量（Cookie/token/设备指纹）一起清掉，不留任何痕迹。
 */
import CryptoJS from 'crypto-js';

import { runPluginProbe } from '@ft/core/pluginProbe';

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
            // 先下载再校验，最后用同一份源码安装：避免"校验的和安装的不是同一份"
            const res = await fetch(url);
            if (!res.ok) {
                lastError = `HTTP ${res.status}`;
                continue;
            }
            const source = await res.text();
            if (!source || source.length < 200) {
                lastError = '下载内容为空或过短';
                continue;
            }
            if (pkg.sha256) {
                const hash = CryptoJS.SHA256(source).toString().toLowerCase();
                if (hash !== pkg.sha256.toLowerCase()) {
                    lastError = `完整性校验失败（期望 ${pkg.sha256.slice(0, 8)}… 实际 ${hash.slice(0, 8)}…）`;
                    continue;
                }
            }
            const result = await pluginManager.installPluginFromSource(source, url);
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
                // 装完立刻体检一次（不阻塞安装结果，失败只落记录）
                void runPluginProbe(pkg.platform).catch(() => {});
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
export function installedPackages(plugins: { platform?: string }[]): ExtensionPackage[] {
    return EXTENSION_PACKAGES.filter(pkg => isPackageInstalled(plugins, pkg.platform));
}
