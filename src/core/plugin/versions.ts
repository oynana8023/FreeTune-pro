/**
 * 版本判定纯函数
 *
 * 插件声明的 `appVersion` 是一个 semver range，App 侧要不要装、要不要替换旧版本，
 * 全看这两个判断。单独成文件是为了让「0.1.2 装不装、3.4.1 比 3.4.0 新不新」
 * 这类问题能直接写用例，而不是要起一个完整的 PluginManager。
 */

import { compareVersions, satisfies } from 'compare-versions';

import { pluginEngineVersion } from '@/infra/device';

/** 插件要求的 App 版本 vs 当前 App；不满足=true（范围非法则宽容返 false） */
export function appVersionMismatch(range?: string): boolean {
    if (!range) {
        return false;
    }
    try {
        return !satisfies(pluginEngineVersion, range);
    } catch {
        return false;
    }
}

/** a 是否严格新于 b（缺失/非法版本 → false） */
export function isNewer(a?: string, b?: string): boolean {
    if (!a || !b) {
        return false;
    }
    try {
        return compareVersions(a, b) > 0;
    } catch {
        return false;
    }
}
