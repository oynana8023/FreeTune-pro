/**
 * zip 插件包导入
 *
 * 常见于别人打包好的「一个包多个 .js」：解出所有 .js 逐个安装，
 * 单个失败不影响其它文件，结果按文件顺序返回。
 * 只在本地文件路径上工作（网络 zip 先落盘再走同一条路）。
 */
import { readFile } from "@dr.pogodin/react-native-fs";
import i18n from "@ft/i18n";
import JSZip from "jszip";

import PluginManager from "@/compat/pluginManager";

import type { IInstallPluginResult } from "@ft/types/core/pluginManager";

const MAX_FILE_BYTES = 4 * 1024 * 1024;

export async function installPluginsFromZip(
    path: string,
): Promise<IInstallPluginResult[]> {
    let zip: JSZip;
    try {
        const base64 = await readFile(path, "base64");
        zip = await JSZip.loadAsync(base64, { base64: true });
    } catch (e: unknown) {
        return [
            {
                success: false,
                message: i18n.t("plugin.zip.bad", { reason: String((e as Error | undefined)?.message ?? e) }),
                pluginUrl: path,
            },
        ];
    }

    const entries = Object.values(zip.files).filter(
        f => !f.dir && f.name.toLowerCase().endsWith(".js"),
    );
    if (!entries.length) {
        return [
            {
            success: false,
            message: i18n.t("plugin.zip.empty"),
            pluginUrl: path,
        },
        ];
    }

    const results: IInstallPluginResult[] = [];
    for (const entry of entries) {
        let text: string;
        try {
            const blob = await entry.async("uint8array");
            if (blob.byteLength > MAX_FILE_BYTES) {
                results.push({
                    success: false,
                    message: i18n.t("plugin.zip.tooLarge", { name: entry.name }),
                    pluginUrl: `${path}#${entry.name}`,
                });
                continue;
            }
            text = await entry.async("string");
        } catch (e: unknown) {
            results.push({
                success: false,
                message: i18n.t("plugin.zip.readFail", {
                    name: entry.name,
                    reason: String((e as Error | undefined)?.message ?? e),
                }),
                pluginUrl: `${path}#${entry.name}`,
            });
            continue;
        }
        try {
            const one = await PluginManager.installPluginFromSource(
                text,
                `${path}#${entry.name}`,
            );
            results.push(one);
        } catch (e: unknown) {
            results.push({
                success: false,
                message: String((e as Error | undefined)?.message ?? e),
                pluginUrl: `${path}#${entry.name}`,
            });
        }
    }
    return results;
}
