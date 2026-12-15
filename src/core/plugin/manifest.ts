/**
 * 订阅清单与插件地址的纯函数层
 *
 * 原来这些逻辑都长在 PluginManager 的私有方法里（类里 1700 行，改一处要读整页），
 * 它们其实不依赖任何实例状态：给一段文本或一个地址就能算出结果。
 * 抽到这里之后，安装流程只负责「取文本 → 交给这里解析 → 装」，
 * 解析规则也能被单测直接钉住，不用造一个 manager。
 */

import { safeParse } from '@/utils/json';

/** 取 path 段判扩展名，避免 ?query/#fragment 干扰（对 URL 与本地路径都成立） */
export function isJsonSource(urlOrPath: string): boolean {
    const path = urlOrPath.split(/[?#]/)[0] ?? '';
    return path.toLowerCase().endsWith('.json');
}

/** 清单条目 → 绝对地址：绝对 URL 原样用，相对 file 按清单所在目录拼 */
export function resolveEntryUrl(raw: string, baseUrl?: string): string {
    if (/^https?:\/\//i.test(raw) || raw.startsWith('data:')) {
        return raw;
    }
    if (!baseUrl || !/^http/i.test(baseUrl)) {
        return raw;
    }
    const slash = baseUrl.split(/[?#]/)[0]?.lastIndexOf('/') ?? -1;
    return slash > 0 ? `${baseUrl.slice(0, slash + 1)}${raw}` : raw;
}

/**
 * 解析订阅清单 JSON：{ plugins: [{ url }] } / { packages: [{ file }] } → url 列表
 * 不是 JSON、或 JSON 里没有这两个数组，都返 null（= 这不是一份清单）；空数组是合法的空清单
 */
export function parsePluginUrls(jsonText: string, baseUrl?: string): string[] | null {
    const data = safeParse<{
        plugins?: unknown[];
        packages?: unknown[];
    }>(jsonText);
    if (data === undefined) {
        return null;
    }
    const pick = (list: unknown[], field: 'url' | 'file'): string[] =>
        list.flatMap(entry => {
            const raw = (entry as Record<string, unknown> | null)?.[field];
            const trimmed = typeof raw === 'string' ? raw.trim() : '';
            return trimmed ? [resolveEntryUrl(trimmed, baseUrl)] : [];
        });
    // schema 2 清单（packages + file）优先：这是我们自己文档里的格式，也是仓库实际在用的
    if (Array.isArray(data.packages)) {
        return pick(data.packages, 'file').concat(pick(data.packages, 'url'));
    }
    if (Array.isArray(data.plugins)) {
        return pick(data.plugins, 'url');
    }
    return null;
}
