/**
 * 扩展包仓库清单（主程序只放“下载地址 + 元信息”，不内置任何音源源码/凭据）
 *
 * 每个包里可以带多种能力：播放源、评论源、歌词源、榜单/歌单源。
 * 引擎按插件声明的方法自动识别能力，所以“一个包全能”和“按能力拆包”都能装。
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
    /** 下载源，按顺序尝试（国内镜像 + CDN 兜底） */
    urls: string[];
    /** 装好后可进的账号/设置页路由名，没有登录需求就不填 */
    accountRoute?: string;
    /** 协议 v2：包内平台能力矩阵；缺省表示按插件级能力处理（兼容 v1） */
    vendors?: VendorDeclaration[];
    /** 源码 sha256（低 64 位十六进制）；清单给了就校验，不给就跳过 */
    sha256?: string;
}

const RAW = 'https://raw.githubusercontent.com/oynana8023/FreeTune-pro/main/plugins';
const CDN = 'https://cdn.jsdelivr.net/gh/oynana8023/FreeTune-pro@main/plugins';
const MIRROR = 'https://ghproxy.net/https://raw.githubusercontent.com/oynana8023/FreeTune-pro/main/plugins';

function sources(file: string, cacheKey: string): string[] {
    // 国内网络 raw 常超时；CDN 通常最快，镜像次之，raw 兜底。
    // 每个源在 installer 里最多等 8s，三个源串下来仍能在半分钟内给出结论。
    return [
        `${CDN}/${file}?v=${cacheKey}`,
        `${MIRROR}/${file}`,
        `${RAW}/${file}`,
    ];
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
                abilities: { search: 1, play: 0, lyric: 1, comment: 0, mv: 0, rank: 1, sheet: 1, album: 1, artist: 0 },
            },
        ],
        version: '3.2.0',
        sha256: '69fbc7399ceb782ba4817b422e31d1c94543f39a9e066bdaadbeeb31b2b26548',
        urls: sources('kugou-lite.js', '3.2.0'),
        accountRoute: 'kugou-account',
    },
];

/**
 * 远程清单：驱动「插件在线更新」。
 * 只要仓库里的 manifest.json 版本号变了，App 下次启动就会自动拉新插件，
 * 以后改接口/加平台都只动插件 + 清单，不用重新编译安装包。
 */
const MANIFEST_URLS = [
    `${MIRROR}/manifest.json`,
    `${CDN}/manifest.json?v=${Date.now()}`,
    `${RAW}/manifest.json`,
];

export interface RemotePackage extends ExtensionPackage {
    file?: string;
}

export async function fetchRemoteManifest(): Promise<RemotePackage[]> {
    for (const url of MANIFEST_URLS) {
        try {
            const res = await fetch(url);
            if (!res.ok) {
                continue;
            }
            const text = await res.text();
            const json = JSON.parse(text);
            const list = Array.isArray(json?.packages) ? json.packages : [];
            const mapped: RemotePackage[] = list
                .filter((item: any) => item && item.platform && item.version)
                .map((item: any) => ({
                    id: String(item.id || item.platform),
                    platform: String(item.platform),
                    name: String(item.name || item.platform),
                    desc: String(item.desc || ''),
                    abilities: Array.isArray(item.abilities) ? item.abilities : [],
                    version: String(item.version),
                    urls: sources(
                    String(item.file || `${item.platform}.js`),
                    String(item.version),
                ),
                    accountRoute: item.accountRoute,
                    vendors: Array.isArray(item.vendors) ? item.vendors : undefined,
                    sha256: typeof item.sha256 === 'string' ? item.sha256 : undefined,
                    file: item.file,
                }));
            if (mapped.length) {
                return mapped;
            }
        } catch {
            // 下一个源
        }
    }
    return [];
}

/** 把「GitHub 仓库地址」解析成 raw 清单地址（支持 https://github.com/o/r、/tree/branch） */
function gitHubRepoToRaw(path: string): { owner: string; repo: string; branch: string } | null {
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
    return { owner: parts[1] ?? '', repo: parts[2] ?? '', branch: parts[4] || 'main' };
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

export function findPackage(id: string): ExtensionPackage | undefined {
    return EXTENSION_PACKAGES.find(item => item.id === id);
}
