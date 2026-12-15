/**
 * App 自身更新检查（只查 + 跳转下载页，不做静默热更）
 *
 * 音源能在线更新，App 不能：Android 侧包外热更风险太高（签名、权限、原生模块都会变）。
 * 所以这里只做「版本号对比 + 一条可点的提示」，用户自己去 Release 页拿新 APK 覆盖安装。
 *
 * 数据源：GitHub Releases 的 latest；国内直连 api.github.com 常被断，失败自动走 gh-proxy。
 */
import axios from "axios";

export const RELEASE_REPO = "oynana8023/FreeTune-pro";
export const RELEASE_PAGE = `https://github.com/${RELEASE_REPO}/releases/latest`;

const API_URL = `https://api.github.com/repos/${RELEASE_REPO}/releases/latest`;
const API_CANDIDATES = [
    API_URL,
    `https://gh-proxy.com/${API_URL}`,
    `https://ghfast.top/${API_URL}`,
];

export interface IAppRelease {
    /** 去掉前缀 v 的版本号，如 0.1.0 */
    version: string;
    /** 原始 tag，如 v0.1.0 */
    tag: string;
    /** 发布标题（为空时用 tag） */
    name: string;
    /** 发布页地址 */
    url: string;
    /** 正文（用于展示更新摘要，可能为空） */
    notes: string;
}

/** 版本号切成数字段：0.1.0-beta.2 → [0,1,0]，同时返回是否预发布 */
export function parseVersion(input: string): {
    parts: number[];
    prerelease: string;
} {
    const text = String(input ?? "").trim().replace(/^v/i, "");
    const [core, pre = ""] = text.split(/[-+]/);
    const parts = (core ?? "")
        .split(".")
        .map(segment => {
            const num = Number.parseInt(segment.replace(/[^0-9]/g, ""), 10);
            return Number.isFinite(num) ? num : 0;
        });
    return { parts, prerelease: pre };
}

/**
 * 比较版本：a > b 返回 1，相等 0，a < b 返回 -1。
 * 主版本号相同才比预发布标记：带预发布的一定小于同号正式版。
 */
export function compareVersion(a: string, b: string): number {
    const left = parseVersion(a);
    const right = parseVersion(b);
    const len = Math.max(left.parts.length, right.parts.length);
    for (let i = 0; i < len; i += 1) {
        const x = left.parts[i] ?? 0;
        const y = right.parts[i] ?? 0;
        if (x !== y) {
            return x > y ? 1 : -1;
        }
    }
    if (left.prerelease && !right.prerelease) {
        return -1;
    }
    if (!left.prerelease && right.prerelease) {
        return 1;
    }
    return 0;
}

/** 把 Release 接口的 json 归一成结构（纯函数，便于单测） */
export function extractRelease(json: any): IAppRelease | null {
    const tag = String(json?.tag_name ?? "").trim();
    const version = tag.replace(/^v/i, "");
    if (!version || !/^[0-9]/.test(version)) {
        return null;
    }
    return {
        version,
        tag: tag || `v${version}`,
        name: String(json?.name ?? "").trim() || tag || `v${version}`,
        url: String(json?.html_url ?? "").trim() || RELEASE_PAGE,
        notes: String(json?.body ?? "").trim(),
    };
}

/** 依次尝试直连与两个代理，返回第一个可解析的 Release */
export async function fetchLatestRelease(
    timeoutMs = 6000,
): Promise<IAppRelease | null> {
    for (const url of API_CANDIDATES) {
        try {
            const res = await axios.get(url, {
                timeout: timeoutMs,
                responseType: "json",
                headers: { Accept: "application/vnd.github+json" },
                validateStatus: () => true,
            });
            if (res.status !== 200) {
                continue;
            }
            const release = extractRelease(res.data);
            if (release) {
                return release;
            }
        } catch {
            // 换下一个候选
        }
    }
    return null;
}

export interface IUpdateCheckResult {
    /** 是否查到发布信息（false 表示网络不通或仓库还没有 Release） */
    reachable: boolean;
    /** 远端是否有更高版本 */
    hasUpdate: boolean;
    latest?: IAppRelease;
    current: string;
}

/** 检查更新：返回结构化结果，UI 自己决定怎么提示 */
export async function checkAppUpdate(
    currentVersion: string,
): Promise<IUpdateCheckResult> {
    const latest = await fetchLatestRelease();
    if (!latest) {
        return { reachable: false, hasUpdate: false, current: currentVersion };
    }
    return {
        reachable: true,
        hasUpdate: compareVersion(latest.version, currentVersion) > 0,
        latest,
        current: currentVersion,
    };
}
