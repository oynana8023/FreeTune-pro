/**
 * 通用扩展包安装 / 卸载
 *
 * 规则（用户口径）：主程序是空壳，扩展包由这里从网络下载安装；
 * 卸载时把插件源码、插件变量（Cookie/token/设备指纹）一起清掉，不留任何痕迹。
 */
import { runPluginProbe } from '@ft/core/pluginProbe';
import CryptoJS from 'crypto-js';

import pluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import { pushCookieToPlugin } from './kugouLite';
import { clearCookie as clearKugouCookie, readCookie } from './kugouLite/api';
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

/**
 * 带超时的 fetch。
 * 旧实现直接 await fetch：移动网络下某个镜像挂住（TCP 建连后不返回），
 * 会一直转圈、永远等不到下一个下载源，用户看到的就是「按钮一直在转」。
 */
async function fetchWithTimeout(
    url: string,
    timeoutMs: number,
): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

/** 只展示主机名，报错里不必带整条 URL */
function sourceHost(url: string): string {
    const match = /^https?:\/\/([^/]+)/.exec(url);
    return match?.[1] ?? 'source';
}

/** 单个下载源最多等 8s；三个源串起来最多 24s，超过就报错而不是无限转圈 */
const SOURCE_TIMEOUT = 8000;

export async function installPackage(
    pkg: ExtensionPackage,
): Promise<{ message: string }> {
    let lastError = '';
    // 逐个源记失败原因，最后一起交给卡片显示：用户能直接看到是超时、404 还是校验不过
    const attempts: string[] = [];
    for (const url of pkg.urls) {
        try {
            // 先下载再校验，最后用同一份源码安装：避免"校验的和安装的不是同一份"
            const res = await fetchWithTimeout(url, SOURCE_TIMEOUT);
            if (!res.ok) {
                lastError = `HTTP ${res.status}`;
                attempts.push(sourceHost(url) + ' ' + lastError);
                continue;
            }
            const source = await res.text();
            if (!source || source.length < 200) {
                lastError = '下载内容为空或过短';
                attempts.push(sourceHost(url) + ' ' + lastError);
                continue;
            }
            if (pkg.sha256) {
                const hash = CryptoJS.SHA256(source).toString().toLowerCase();
                if (hash !== pkg.sha256.toLowerCase()) {
                    lastError = `完整性校验失败（期望 ${pkg.sha256.slice(
                        0,
                        8,
                    )}… 实际 ${hash.slice(0, 8)}…）`;
                    attempts.push(sourceHost(url) + ' ' + lastError);
                    continue;
                }
            }
            const result = await pluginManager.installPluginFromSource(
                source,
                url,
            );
            if (!result.success) {
                lastError = result.message || '';
                attempts.push(sourceHost(url) + ' ' + lastError);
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
            lastError = `拿到的版本是 ${installed?.version || '未知'}，不是 ${
                pkg.version
            }`;
            attempts.push(sourceHost(url) + ' ' + lastError);
            await uninstallPackage(pkg).catch(() => undefined);
        } catch (error) {
            const err = error as Error;
            lastError =
                err?.name === 'AbortError'
                    ? `下载超时（${SOURCE_TIMEOUT / 1000}s）`
                    : err.message;
            attempts.push(sourceHost(url) + ' ' + lastError);
        }
    }
    // 三个源都失败：把各自原因拼上，卡片上能直接看出是网络、镜像还是校验的问题
    throw new Error(
        attempts.length
            ? `${attempts.join('；')}`
            : lastError || `${pkg.name} 下载失败，请检查网络后重试`,
    );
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
