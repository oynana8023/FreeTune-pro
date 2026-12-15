import PersistStatus from "@ft/utils/persistStatus";
import axios from "axios";

/**
 * GitHub 原始文件的镜像池。
 *
 * 国内直连 raw.githubusercontent.com 经常直接 Network Error（订阅弹「无效」就是它），
 * 所以同一个文件要准备多条等价地址：直连、两个反向代理、jsDelivr 三节点。
 * 策略：全部并发发起，**优先采纳不走缓存的主机**（代理/直连拿到的一定是最新），
 * 只有缓存型主机（jsDelivr 系，分支内容可能缓存数小时）先回来时再等一小会儿，
 * 等不到非缓存结果才退而求其次用它。
 */

export interface GithubRawRef {
    owner: string;
    repo: string;
    branch: string;
    file: string;
}

const CACHED_HOSTS = ["cdn.jsdelivr.net", "fastly.jsdelivr.net", "gcore.jsdelivr.net"];

const RAW_HOST = "raw.githubusercontent.com";

/** 反向代理前缀：URL 形式是 `<proxy>/https://raw.githubusercontent.com/...` */
const PROXIES = ["https://gh-proxy.com/", "https://ghfast.top/"];

function clean(url: string): string {
    return url.trim().replace(/^https?:\/\//i, "");
}

/**
 * 把各种形式的 GitHub 文件地址归一成 owner/repo/branch/file。
 *
 * 支持：raw.githubusercontent.com、github.com/<o>/<r>/(blob|raw)/<b>/<f>、
 * cdn.jsdelivr.net/gh/<o>/<r>@<b>/<f>、gh-proxy / ghfast 包裹形式。
 */
export function parseGithubFileUrl(url: string): GithubRawRef | null {
    let text = clean(url);
    // 代理包裹：gh-proxy.com/https://raw.githubusercontent.com/...
    text = text.replace(/^[^/]+\.(?:com|top|net|org)\/https?:\/\//i, "");
    text = text.replace(/^https?:\/\//i, "");

    const raw = text.match(/^raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i);
    if (raw) {
        return {
            owner: raw[1] ?? "",
            repo: raw[2] ?? "",
            branch: raw[3] ?? "",
            file: raw[4] ?? "",
        };
    }

    // jsDelivr: gh/<o>/<r>@<b>/<f>
    const jsd = text.match(/^(?:cdn|fastly|gcore)\.jsdelivr\.net\/gh\/([^/]+)\/([^/@]+)@([^/]+)\/(.+)$/i);
    if (jsd) {
        return {
            owner: jsd[1] ?? "",
            repo: jsd[2] ?? "",
            branch: jsd[3] ?? "",
            file: jsd[4] ?? "",
        };
    }

    const hub = text.match(/^github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw|tree)\/([^/]+)\/(.+)$/i);
    if (hub) {
        return {
            owner: hub[1] ?? "",
            repo: hub[2] ?? "",
            branch: hub[3] ?? "",
            file: hub[4] ?? "",
        };
    }
    return null;
}

function isCachedHost(url: string): boolean {
    try {
        const host = new URL(url).hostname;
        return CACHED_HOSTS.includes(host);
    } catch {
        return false;
    }
}

/**
 * 一个 GitHub 文件地址 → 一组等价地址（顺序只是提示，实际是并发竞速）。
 * 非 GitHub 地址（gitee / 自建站 / 相对路径）原样返回，不掺镜像。
 */
export function githubMirrorCandidates(url: string, version?: string): string[] {
    const ref = parseGithubFileUrl(url);
    if (!ref || !ref.owner || !ref.repo || !ref.branch || !ref.file) {
        return url.trim() ? [url.trim()] : [];
    }
    const { owner, repo, branch, file } = ref;
    const raw = `https://${RAW_HOST}/${owner}/${repo}/${branch}/${file}`;
    const suffix = version ? `?v=${encodeURIComponent(version)}` : "";
    const list = [
        raw,
        ...PROXIES.map(prefix => `${prefix}${raw}`),
        `https://cdn.jsdelivr.net/gh/${owner}/${repo}@${branch}/${file}${suffix}`,
        `https://fastly.jsdelivr.net/gh/${owner}/${repo}@${branch}/${file}${suffix}`,
        `https://gcore.jsdelivr.net/gh/${owner}/${repo}@${branch}/${file}${suffix}`,
    ];
    return list.filter((item, index) => list.indexOf(item) === index);
}

/**
 * 镜像主机记忆
 *
 * 以前每次订阅都要 6 路并发竞速：同一台机器上「直连必挂、只有 gh-proxy 通」的网络，
 * 每次都得白等直连失败 + jsDelivr 宽限，订阅五个插件能卡十几秒。
 * 现在按「owner/repo/branch」记住上一次真正拿到内容的主机，下次先单独试它（1.2s 起步），
 * 成功就直接返回；失败才回到完整竞速，并清掉这条记忆。
 */
const MEMORY_TTL = 7 * 24 * 60 * 60 * 1000;
const MEMORY_MAX = 60;
const MEMORY_HEAD_START_MS = 2500;

function hostnameOf(url: string): string {
    try {
        return new URL(url).hostname;
    } catch {
        return "";
    }
}

/** 记忆键：owner/repo/branch；非 GitHub 地址返回空串 */
export function mirrorMemoryKey(url: string): string {
    const ref = parseGithubFileUrl(url);
    if (!ref || !ref.owner || !ref.repo || !ref.branch) {
        return "";
    }
    return `${ref.owner}/${ref.repo}/${ref.branch}`;
}

/** 纯函数：从记忆表里取可用主机（过期视为没有） */
export function readMirrorMemory(
    map: Record<string, { host: string; ts: number }> | null | undefined,
    key: string,
    now: number = Date.now(),
): string {
    if (!map || !key) {
        return "";
    }
    const entry = map[key];
    if (!entry?.host) {
        return "";
    }
    return now - (entry.ts ?? 0) <= MEMORY_TTL ? entry.host : "";
}

function rememberMirrorHost(key: string, host: string): void {
    if (!key || !host) {
        return;
    }
    const now = Date.now();
    const map = { ...(PersistStatus.get("ext.mirrorHostMap") ?? {}) };
    map[key] = { host, ts: now };
    // 只留最近 60 条，避免无限增长
    const keys = Object.keys(map);
    if (keys.length > MEMORY_MAX) {
        keys
            .sort((a, b) => (map[a]?.ts ?? 0) - (map[b]?.ts ?? 0))
            .slice(0, keys.length - MEMORY_MAX)
            .forEach(dead => {
                delete map[dead];
            });
    }
    PersistStatus.set("ext.mirrorHostMap", map);
}

function forgetMirrorHost(key: string): void {
    const map = PersistStatus.get("ext.mirrorHostMap");
    if (!map || !key || !map[key]) {
        return;
    }
    const next = { ...map };
    delete next[key];
    PersistStatus.set("ext.mirrorHostMap", next);
}

function asText(data: unknown): string {
    if (typeof data === "string") return data;
    if (data == null) return "";
    if (typeof data === "object") return JSON.stringify(data);
    return String(data);
}

interface IHit {
    text: string;
    url: string;
}

/** 并发取第一批可用的内容；`graceMs` 是等"非缓存主机"的额外时间 */
export async function fetchTextAny(
    candidates: readonly string[],
    timeoutMs = 6000,
    graceMs = 2500,
): Promise<IHit | null> {
    const list = candidates.filter((item, index) => item && candidates.indexOf(item) === index);
    if (!list.length) {
        return null;
    }
    return new Promise<IHit | null>(resolve => {
        let settled = false;
        let pending = list.length;
        let cached: IHit | null = null;
        let graceTimer: ReturnType<typeof setTimeout> | undefined;

        const finish = (hit: IHit | null): void => {
            if (settled) return;
            settled = true;
            if (graceTimer) clearTimeout(graceTimer);
            resolve(hit);
        };
        const maybeFinish = (): void => {
            if (pending <= 0 && !settled) finish(cached);
        };
        const armGrace = (): void => {
            if (graceTimer || !cached) return;
            graceTimer = setTimeout(() => finish(cached), graceMs);
        };

        list.forEach(candidate => {
            axios
                .get(candidate, {
                    timeout: timeoutMs,
                    responseType: "text",
                    transformResponse: [(data: unknown) => data],
                    validateStatus: () => true,
                })
                .then(res => {
                    pending -= 1;
                    const text = asText(res.data);
                    if (res.status === 200 && text) {
                        const hit: IHit = { text, url: candidate };
                        if (!isCachedHost(candidate)) {
                            finish(hit);
                            return;
                        }
                        if (!cached) {
                            cached = hit;
                            armGrace();
                        }
                    }
                    maybeFinish();
                })
                .catch(() => {
                    pending -= 1;
                    maybeFinish();
                });
        });
    });
}

/** 单个地址取文本：GitHub 走镜像竞速，其它地址（gitee 等）直连 */
export async function fetchTextWithMirrors(
    url: string,
    timeoutMs = 9000,
): Promise<IHit | null> {
    const candidates = githubMirrorCandidates(url);
    if (candidates.length === 1) {
        const only = candidates[0] as string;
        try {
            const res = await axios.get(only, {
                timeout: timeoutMs,
                responseType: "text",
                transformResponse: [(data: unknown) => data],
                validateStatus: () => true,
                headers: { "Cache-Control": "no-cache" },
            });
            const text = asText(res.data);
            return res.status === 200 && text ? { text, url: only } : null;
        } catch {
            return null;
        }
    }
    const key = mirrorMemoryKey(url);
    const host = readMirrorMemory(
        PersistStatus.get("ext.mirrorHostMap"),
        key,
    );
    const head = host
        ? candidates.find(item => hostnameOf(item) === host)
        : undefined;
    if (head) {
        const quick = await fetchTextAny([head], Math.min(timeoutMs, MEMORY_HEAD_START_MS));
        if (quick) {
            rememberMirrorHost(key, host);
            return quick;
        }
        // 记忆失效（代理挂了/换了网络）：清掉，回到完整竞速
        forgetMirrorHost(key);
    }
    const hit = await fetchTextAny(candidates, timeoutMs);
    if (hit) {
        rememberMirrorHost(key, hostnameOf(hit.url));
    }
    return hit;
}
