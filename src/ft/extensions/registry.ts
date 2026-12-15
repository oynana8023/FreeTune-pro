import axios from "axios";

import { sessionLog } from "@/core/sessionLog";

/**
 * 扩展包元信息（仅用于界面展示与能力声明，主程序不内置任何源码/凭据）
 *
 * 空壳原则：App 里不存任何第三方包的下载地址。用户要么从作者处拿 .js 文件本地导入，
 * 要么自己贴仓库地址（github/gitee）走「导入」流程，App 不主动发起任何分发请求。
 */
/** 协议 v2：包内平台与能力声明 */
export interface VendorAbilities {
    search?: 0 | 1;
    play?: 0 | 1;
    lyric?: 0 | 1;
    comment?: 0 | 1;
    mv?: 0 | 1;
    rank?: 0 | 1;
    sheet?: 0 | 1;
    album?: 0 | 1;
    artist?: 0 | 1;
    login?: 'qr' | 'cookie' | 'oauth' | 'none';
}

export interface VendorDeclaration {
    id: string;
    name: string;
    priority?: number;
    abilities: VendorAbilities;
}

export interface ExtensionPackage {
    /** 稳定标识，用于安装记录与去重 */
    id: string;
    /** 插件里的 platform 字段，安装后按它查实体 */
    platform: string;
    name: string;
    desc: string;
    /** 能力标签，仅用于展示 */
    abilities: string[];
    version: string;
    /**
     * 下载源：仅当用户自己提供仓库地址时才有值。
     * 主程序内置条目一律不填，保证 App 里没有任何预置分发链接。
     */
    urls?: string[];
    /** 装好后可进的账号/设置页路由名，没有登录需求就不填 */
    accountRoute?: string;
    /** 协议 v2：包内平台能力矩阵；缺省表示按插件级能力处理（兼容 v1） */
    vendors?: VendorDeclaration[];
    /** 源码 sha256（低 64 位十六进制）；清单给了就校验，不给就跳过 */
    sha256?: string;
}

export const EXTENSION_PACKAGES: ExtensionPackage[] = [
    {
        id: 'kugou-lite',
        platform: 'kugou-lite',
        name: '夏风Pro',
        desc: '一个包带全部：播放酷狗优先、网易云兜底；榜单/新碟/推荐歌单可在酷狗、网易云、QQ 三平台间切换，评论、MV、歌手写真都在这里。',
        abilities: ['播放（酷狗→网易云）', '评论源', 'MV', '三平台榜单/新碟/歌单', '歌手写真', '歌词', '签到'],
        vendors: [
            {
                id: 'kugou',
                name: '酷狗概念版',
                priority: 1,
                abilities: { search: 1, play: 1, lyric: 1, comment: 1, mv: 1, rank: 1, sheet: 1, album: 1, artist: 1, login: 'qr' },
            },
            {
                id: 'netease',
                name: '网易云',
                priority: 2,
                abilities: { search: 1, play: 1, lyric: 1, comment: 1, mv: 1, rank: 1, sheet: 1, album: 1, artist: 1, login: 'cookie' },
            },
            {
                id: 'qq',
                name: 'QQ音乐',
                priority: 3,
                abilities: { search: 1, play: 0, lyric: 0, comment: 0, mv: 0, rank: 1, sheet: 1, album: 1, artist: 0 },
            },
        ],
        version: "3.4.1",
        accountRoute: 'kugou-account',
    },
];

/** 用户自己导入的仓库清单条目（urls 由用户提供的仓库地址派生） */
export interface RemotePackage extends ExtensionPackage {
    file?: string;
}

/**
 * 把「GitHub 仓库地址」解析成 raw 清单地址（支持 https://github.com/o/r、/tree/branch）
 *
 * `/tree/<branch>` 会被归一成 `o/r/<branch>`，分支落在 parts[3]；
 * 早前这里读 parts[4]，导致「指定分支的仓库地址」永远被当成 main
 * （音源独立在 sources 分支后必须修，否则订阅 /tree/sources 会去 main 找清单）。
 */
export function gitHubRepoToRaw(path: string): { owner: string; repo: string; branch: string } | null {
    const cleaned = path.replace(/https?:\/\//, '').replace(/\.git$/, '').replace(/\/tree\//, '/');
    const parts = cleaned.split('/');
    if (parts[0] !== 'github.com' && parts[0] !== 'raw.githubusercontent.com') {
        return null;
    }
    if (parts[0] === 'raw.githubusercontent.com') {
        if (parts.length < 4) return null;
        return { owner: parts[1] ?? '', repo: parts[2] ?? '', branch: parts[3] ?? 'main' };
    }
    if (parts.length < 3) return null;
    return { owner: parts[1] ?? '', repo: parts[2] ?? '', branch: parts[3] || 'main' };
}

/** Gitee 仓库地址 → 原始文件地址（https://gitee.com/o/r、/tree/branch） */
function giteeRepoToRaw(path: string): { owner: string; repo: string; branch: string } | null {
    const cleaned = path.replace(/https?:\/\//, '').replace(/\.git$/, '');
    const parts = cleaned.split('/');
    if (parts[0] !== 'gitee.com' || parts.length < 3) {
        return null;
    }
    const tree = parts.indexOf('tree');
    return {
        owner: parts[1] ?? '',
        repo: parts[2] ?? '',
        branch: tree >= 0 ? parts[tree + 1] ?? '' : '',
    };
}

/** 在线仓库导入：读仓库里的 plugins/manifest.json（找不到再试根目录 manifest.json） */
export async function resolveRepoManifest(url: string): Promise<RemotePackage[]> {
    const trimmed = url.trim();
    const gitee = giteeRepoToRaw(trimmed);
    const repo = gitee ? null : gitHubRepoToRaw(trimmed);
    if (!gitee && !repo) {
        return [];
    }
    const owner = (gitee ?? repo)?.owner ?? '';
    const name = (gitee ?? repo)?.repo ?? '';
    const branchNames = gitee
        ? [gitee.branch || 'master', 'master', 'main']
        : [(repo?.branch || 'main')];
    const branch = branchNames[0] ?? 'master';
    const candidates = gitee
        ? branchNames.flatMap(b => [
              `https://gitee.com/${owner}/${name}/raw/${b}/plugins/manifest.json`,
              `https://gitee.com/${owner}/${name}/raw/${b}/manifest.json`,
          ])
        : [
              `https://raw.githubusercontent.com/${owner}/${name}/${branchNames[0]}/plugins/manifest.json`,
              `https://raw.githubusercontent.com/${owner}/${name}/${branchNames[0]}/manifest.json`,
          ];
    for (const candidate of candidates) {
        try {
            const res = await fetch(candidate);
            if (!res.ok) continue;
            const json = JSON.parse(await res.text());
            const list = Array.isArray(json?.packages) ? json.packages : [];
            if (!list.length) continue;
            const dir = candidate.includes('/plugins/') ? 'plugins/' : '';
            return list
                .filter((item: any) => item && item.platform && item.version)
                .map((item: any) => ({
                    id: String(item.id || item.platform),
                    platform: String(item.platform),
                    name: String(item.name || item.platform),
                    desc: String(item.desc || ''),
                    abilities: Array.isArray(item.abilities) ? item.abilities : [],
                    version: String(item.version),
                    urls: gitee
                        ? [
                              `https://gitee.com/${owner}/${name}/raw/${branch}/${dir}${item.file || item.platform + '.js'}`,
                              `https://gitee.com/${owner}/${name}/raw/master/${dir}${item.file || item.platform + '.js'}`,
                          ]
                        : [
                              `https://raw.githubusercontent.com/${owner}/${name}/${branch}/${dir}${item.file || item.platform + '.js'}`,
                              `https://cdn.jsdelivr.net/gh/${owner}/${name}@${branch}/${dir}${item.file || item.platform + '.js'}?v=${item.version}`,
                          ],
                    accountRoute: item.accountRoute,
                    vendors: Array.isArray(item.vendors) ? item.vendors : undefined,
                    sha256: typeof item.sha256 === 'string' ? item.sha256 : undefined,
                    file: item.file,
                }));
        } catch {
            // next
        }
    }
    return [];
}


/** 最近一次仓库→清单解析失败的原因，给 UI 提示和日志用 */
export let repoResolveError = "";

/** 仓库地址 → 真正可用的清单地址：订阅框只收 .js/.json，仓库地址得先归一成 raw manifest */
export async function resolveRepoManifestUrl(url: string): Promise<string | null> {
    repoResolveError = "";

    const trimmed = url.trim();
    const gitee = giteeRepoToRaw(trimmed);
    const repo = gitee ? null : gitHubRepoToRaw(trimmed);
    if (!gitee && !repo) {
        return null;
    }
    const owner = (gitee ?? repo)?.owner ?? '';
    const name = (gitee ?? repo)?.repo ?? '';
    const branchNames = gitee
        ? [gitee.branch || 'master', 'master', 'main']
        : [(repo?.branch || 'main')];
    const candidates = gitee
        ? branchNames.flatMap(b => [
              `https://gitee.com/${owner}/${name}/raw/${b}/plugins/manifest.json`,
              `https://gitee.com/${owner}/${name}/raw/${b}/manifest.json`,
          ])
        : [
              `https://raw.githubusercontent.com/${owner}/${name}/${branchNames[0]}/plugins/manifest.json`,
              `https://raw.githubusercontent.com/${owner}/${name}/${branchNames[0]}/manifest.json`,
          ];
    const failures: string[] = [];
    for (const candidate of candidates) {
        try {
            // 用 axios 而非 fetch：移动端 fetch 对 gitee 的 302/JSON 处理不稳，
            // 且拿不到状态码细节，解析失败时无法告诉用户到底卡在哪一步
            const res = await axios.get(candidate, {
                timeout: 12_000,
                responseType: "text",
                headers: {
                    Accept: "application/json, text/plain, */*",
                    "Cache-Control": "no-cache",
                },
                validateStatus: () => true,
            });
            const text =
                typeof res.data === "string" ? res.data : String(res.data ?? "");
            if (res.status !== 200) {
                failures.push(`${candidate} → HTTP ${String(res.status)}`);
                continue;
            }
            const json = JSON.parse(text) as { packages?: unknown[]; plugins?: unknown[] };
            const list = Array.isArray(json?.packages)
                ? json.packages
                : Array.isArray(json?.plugins)
                  ? json.plugins
                  : [];
            if (!list.length) {
                failures.push(`${candidate} → 清单里没有 packages/plugins`);
                continue;
            }
            sessionLog.action("plugin", "订阅地址解析成功", `${url} → ${candidate}`);
            return candidate;
        } catch (error) {
            failures.push(
                `${candidate} → ${String((error as Error)?.message ?? error)}`,
            );
        }
    }
    repoResolveError = failures.join("；");
    sessionLog.action("plugin", "订阅地址解析失败", `${url} · ${repoResolveError}`, "fail");
    return null;
}

export function findPackage(id: string): ExtensionPackage | undefined {
    return EXTENSION_PACKAGES.find(item => item.id === id);
}
