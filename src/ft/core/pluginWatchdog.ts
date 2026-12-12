/**
 * 插件失败看门狗（协议 v2 配套）
 *
 * 规则：同一个插件在同一会话里、10 分钟内累计 3 次"插件自身"失败（不是网络、不是源站），
 * 且本地存有上一版源码（prev-<platform>.js），就自动回退，并提示用户。
 * 一版只回退一次，避免来回抖。
 */
import { rollbackPackage } from "@ft/extensions/installer";
import i18n from "@ft/i18n";
import Toast from "@ft/utils/toast";

import { diagnostics as Diagnostics } from "@/core/diagnostics";

const FAIL_WINDOW_MS = 10 * 60 * 1000;
const FAIL_THRESHOLD = 3;

const failures = new Map<string, number[]>();
const rolledBack = new Set<string>();
let unsubscribe: (() => void) | undefined;

function prune(now: number) {
    for (const [platform, times] of failures) {
        const kept = times.filter(t => now - t < FAIL_WINDOW_MS);
        if (kept.length) {
            failures.set(platform, kept);
        } else {
            failures.delete(platform);
        }
    }
}

async function evaluate(platform: string) {
    if (rolledBack.has(platform)) {
        return;
    }
    const times = failures.get(platform) ?? [];
    if (times.length < FAIL_THRESHOLD) {
        return;
    }
    rolledBack.add(platform);
    failures.delete(platform);
    const ok = await rollbackPackage(platform);
    Toast.warn(
        i18n.t(ok ? "pluginCheck.rollbackOk" : "pluginCheck.rollbackNone"),
    );
}

export function startPluginWatchdog(): () => void {
    stopPluginWatchdog();
    unsubscribe = Diagnostics.subscribe(() => {
        const now = Date.now();
        prune(now);
        for (const span of Diagnostics.getRecentFailures(5)) {
            if (span.owner !== "plugin" || !span.plugin || span.plugin === "-") {
                continue;
            }
            const list = failures.get(span.plugin) ?? [];
            // 同一条失败只记一次
            if (list.some(t => now - t < 2000)) {
                continue;
            }
            list.push(now);
            failures.set(span.plugin, list);
            void evaluate(span.plugin);
        }
    });
    return stopPluginWatchdog;
}

export function stopPluginWatchdog() {
    unsubscribe?.();
    unsubscribe = undefined;
}
