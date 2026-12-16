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
export function extractRelease(json: unknown): IAppRelease | null {
    const data = (json ?? {}) as Record<string, unknown>;
    const tag = String(data.tag_name ?? "").trim();
    const version = tag.replace(/^v/i, "");
    if (!version || !/^[0-9]/.test(version)) {
        return null;
    }
    return {
        version,
        tag: tag || `v${version}`,
        name: String(data.name ?? "").trim() || tag || `v${version}`,
        url: String(data.html_url ?? "").trim() || RELEASE_PAGE,
        notes: String(data.body ?? "").trim(),
    };
}

/** 查询结果的三种结局：查到 / 仓库确实还没有 Release / 网络走不通 */
export type LatestReleaseOutcome =
    | { kind: "ok"; release: IAppRelease }
    | { kind: "no-release" }
    | { kind: "unreachable" };

/**
 * 依次尝试直连与两个代理，返回第一个可解析的 Release。
 *
 * 必须把「404 = 仓库还没有发布版本」和「请求根本没通」分开：
 * 这个仓库长期没有 Release，如果都归成 unreachable，用户点了检查更新
 * 会一直看到「网络不通」——明明网络好好的，只是我们没发版。
 */
export async function fetchLatestReleaseOutcome(
    timeoutMs = 6000,
): Promise<LatestReleaseOutcome> {
    let sawNotFound = false;
    for (const url of API_CANDIDATES) {
        try {
            const res = await axios.get(url, {
                timeout: timeoutMs,
                responseType: "json",
                headers: { Accept: "application/vnd.github+json" },
                validateStatus: () => true,
            });
            if (res.status === 404) {
                // 到得了 GitHub，只是 latest 不存在（没发过 Release / 全是 draft）
                sawNotFound = true;
                continue;
            }
            if (res.status !== 200) {
                continue;
            }
            const release = extractRelease(res.data);
            if (release) {
                return { kind: "ok", release };
            }
        } catch {
            // 换下一个候选
        }
    }
    if (sawNotFound) {
        return { kind: "no-release" };
    }
    return { kind: "unreachable" };
}

/** 兼容旧调用：只要 Release 本体 */
export async function fetchLatestRelease(
    timeoutMs = 6000,
): Promise<IAppRelease | null> {
    const outcome = await fetchLatestReleaseOutcome(timeoutMs);
    return outcome.kind === "ok" ? outcome.release : null;
}

export interface IUpdateCheckResult {
    /** 是否查到发布信息（false 表示网络不通或仓库还没有 Release） */
    reachable: boolean;
    /** 远端是否有更高版本 */
    hasUpdate: boolean;
    latest?: IAppRelease;
    current: string;
    /** 细结局：没查到时要能分清「没有发布版本」和「网络不通」 */
    status: "ok" | "no-release" | "unreachable";
}

/** 检查更新：返回结构化结果，UI 自己决定怎么提示 */
export async function checkAppUpdate(
    currentVersion: string,
): Promise<IUpdateCheckResult> {
    const outcome = await fetchLatestReleaseOutcome();
    if (outcome.kind !== "ok") {
        return {
            reachable: false,
            hasUpdate: false,
            current: currentVersion,
            status: outcome.kind,
        };
    }
    return {
        reachable: true,
        hasUpdate: compareVersion(outcome.release.version, currentVersion) > 0,
        latest: outcome.release,
        current: currentVersion,
        status: "ok",
    };
}
