import { errorLog } from "@ft/utils/log";
import axios from "axios";
import { compare } from "compare-versions";
import DeviceInfo from "react-native-device-info";

/**
 * 版本检查（FreeTune 独立维护版）
 *
 * 早期沿用第三方清单，会把用户导向别人的安装包，
 * 既与本项目无关，也会提示一个「装了也不是这个 App」的更新。
 * 这里改为读取本仓库的 release/version.json：发布新版本时更新该文件即可。
 *
 * 多源冗余：国内网络下 GitHub 各 CDN 的连通性差异很大（raw 常被墙、jsdelivr 偶发超时），
 * 因此并列请求多个镜像，取所有源中版本号最高的一份。只要有一个源返回合法数据，
 * 就视为「已连通」；全部失败才返回 reachable=false，供上层区分「无更新」和「连不上」。
 */
interface IUpdateSource {
    url: string;
    /** GitHub contents API 需要 raw accept 头，其余源不需要 */
    headers?: Record<string, string>;
}

const updateSources: IUpdateSource[] = [
    // 项目已独立运营，版本清单以 Gitee 为准（国内直连，无需镜像）
    { url: "https://gitee.com/star_en/free-tune-player/raw/main/release/version.json" },
    { url: "https://gitee.com/star_en/free-tune-player/raw/master/release/version.json" },
];

/**
 * release/version.json 中 APK 直链配置：按 ABI 精确匹配 + universal 兜底。
 * 每个值既可以是单个字符串（旧格式/单源），也可以是字符串数组（多镜像回退）。
 */
export type ApkSource = string | string[];
export interface IUpdateApk {
    arm64?: ApkSource;
    arm32?: ApkSource;
    x64?: ApkSource;
    x86?: ApkSource;
    universal?: ApkSource;
}

/**
 * GitHub Releases 下载加速镜像。
 * 国内直连 github.com 下载大文件经常超时（用户实测 5s 连接失败），
 * 这里按优先级内置「官方 + 两个实测可用的第三方镜像」；
 * 镜像可能随时失效，所以客户端会逐个回退。
 * 生成候选和解析镜像共用同一份 host 列表，避免“配置里写了却没生成”的不一致。
 */
const APK_MIRROR_BUILDERS: { host: string; build: (url: string) => string }[] = [
    { host: "github.com", build: (url: string) => url }, // 官方直链（海外/网络良好时最快）
    { host: "ghfast.top", build: (url: string) => `https://ghfast.top/${url}` }, // 实测国内稳定可用
    { host: "gh-proxy.com", build: (url: string) => `https://gh-proxy.com/${url}` },
];
/** 历史配置里可能出现的镜像域名：只用于反推官方直链，不参与生成候选，避免每次多等一轮 12s 连接超时 */
const LEGACY_MIRROR_HOSTS = ["gh-proxy.net", "ghproxy.net"];

/** 若传入的是镜像 URL，剥离镜像前缀还原出官方 github 直链 */
function toOfficialUrl(url: string): string | undefined {
    // 官方直链本身
    if (/^https?:\/\/github\.com\/.+\/releases\/download\//.test(url)) return url;
    // 形如 https://ghfast.top/https://github.com/... 的镜像
    for (const host of [
        ...APK_MIRROR_BUILDERS.map(m => m.host).filter(h => h !== "github.com"),
        ...LEGACY_MIRROR_HOSTS,
    ]) {
        const prefix = new RegExp(`^https?://${host.replace(/\./g, "\\.")}/(https?://.+)$`);
        const m = url.match(prefix);
        if (m) return m[1];
    }
    return undefined;
}

/**
 * 把单个或多个源展开为「官方 + 镜像」候选列表（去重、保序）。
 * 既能吃官方直链，也能吃镜像直链；无论 version.json 配哪种，
 * 新客户端都能还原出完整回退链。
 */
export function expandApkSources(source?: ApkSource): string[] {
    if (!source) return [];
    const originals = Array.isArray(source) ? source : [source];
    const result: string[] = [];
    const seen = new Set<string>();
    const push = (u?: string) => {
        if (u && !seen.has(u)) {
            seen.add(u);
            result.push(u);
        }
    };
    // 先加入配置里显式给出的所有源（保持原顺序：配了镜像就优先镜像）
    originals.forEach(push);
    // 为每个源还原出官方直链，再补齐全套镜像候选
    for (const url of originals) {
        const official = toOfficialUrl(url);
        if (official) {
            APK_MIRROR_BUILDERS.forEach(m => push(m.build(official)));
        }
    }
    return result;
}

export interface IUpdateInfo {
    needUpdate: boolean;
    /** 是否至少有一个更新源成功返回数据（false 表示网络不可达，而非「已是最新」） */
    reachable: boolean;
    data: {
        version: string;
        changeLog: string[];
        download: string[];
        /** 应用内直接下载用的 APK 直链（可选，缺省则只提供浏览器下载） */
        apk?: IUpdateApk;
    };
}

/** 兼容 axios 拿到的是对象还是 JSON 字符串；校验必要字段，脏数据直接忽略 */
function parseInfo(raw: unknown): IUpdateInfo["data"] | undefined {
    let obj = raw;
    if (typeof obj === "string") {
        try {
            obj = JSON.parse(obj);
        } catch {
            return undefined;
        }
    }
    if (!obj || typeof obj !== "object") return undefined;
    const info = obj as Partial<IUpdateInfo["data"]>;
    if (
        typeof info.version === "string" &&
        Array.isArray(info.changeLog) &&
        Array.isArray(info.download) &&
        info.download.length > 0
    ) {
        return info as IUpdateInfo["data"];
    }
    return undefined;
}

export default async function checkUpdate(): Promise<IUpdateInfo | undefined> {
    let currentVersion: string;
    try {
        currentVersion = DeviceInfo.getVersion();
    } catch (e) {
        errorLog("获取当前版本失败", String(e));
        return undefined;
    }

    // 并发请求所有更新源；单源失败不影响其它源
    const infos = await Promise.all(
        updateSources.map(async source => {
            try {
                const resp = await axios.get(source.url, {
                    timeout: 8000,
                    headers: source.headers,
                });
                const info = parseInfo(resp?.data);
                if (!info) {
                    errorLog("更新源返回数据格式异常", source.url);
                }
                return info;
            } catch (e) {
                // 单源失败是常态（网络/CDN），记录具体源便于定位，不影响其它源
                errorLog("更新源请求失败", `${source.url} ${String(e)}`);
                return undefined;
            }
        }),
    );

    // 取版本号最高的一份（compare 对非法版本串抛错，这里容错忽略）
    let latest: IUpdateInfo["data"] | undefined;
    for (const info of infos) {
        if (!info) continue;
        try {
            if (!latest || compare(info.version, latest.version, ">")) {
                latest = info;
            }
        } catch {
            // 非法版本串跳过
        }
    }

    // 全部源都失败：返回 reachable=false，让上层明确提示「无法连接」而不是误报「已是最新」
    if (!latest) {
        return { needUpdate: false, reachable: false } as IUpdateInfo;
    }

    try {
        if (compare(latest.version, currentVersion, ">")) {
            return { needUpdate: true, reachable: true, data: latest };
        }
    } catch {
        // 版本格式异常时按「无需更新」处理，避免打扰用户
    }
    return { needUpdate: false, reachable: true, data: latest };
}
