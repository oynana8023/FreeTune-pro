/**
 * 扩展包仓库清单（主程序只放“下载地址 + 元信息”，不内置任何音源源码/凭据）
 *
 * 每个包里可以带多种能力：播放源、评论源、歌词源、榜单/歌单源。
 * 引擎按插件声明的方法自动识别能力，所以“一个包全能”和“按能力拆包”都能装。
 */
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
}

const RAW = 'https://raw.githubusercontent.com/oynana8023/FreeTune-pro/main/plugins';
const CDN = 'https://cdn.jsdelivr.net/gh/oynana8023/FreeTune-pro@main/plugins';
const MIRROR = 'https://ghproxy.net/https://raw.githubusercontent.com/oynana8023/FreeTune-pro/main/plugins';

function sources(file: string, cacheKey: string): string[] {
    // 国内网络 raw 常超时：镜像优先，CDN 次之，raw 兜底
    return [
        `${MIRROR}/${file}`,
        `${CDN}/${file}?v=${cacheKey}`,
        `${RAW}/${file}`,
    ];
}

export const EXTENSION_PACKAGES: ExtensionPackage[] = [
    {
        id: 'kugou-lite',
        platform: 'kugou-lite',
        name: '酷狗音乐概念版',
        desc: '登录概念版后免费听；支持搜索、排行榜、歌单、评论、歌词、每日签到领 VIP 时长。',
        abilities: ['播放源', '评论源', '歌词', '榜单/歌单', 'MV'],
        version: '1.0.13',
        urls: sources('kugou-lite.js', '20261211n'),
        accountRoute: 'kugou-account',
    },
    {
        id: 'netease',
        platform: 'netease',
        name: '网易云音乐',
        desc: '一个包带全：搜索、排行榜、歌单、专辑、歌词、评论、免费曲目播放；MV 暂未开放。',
        abilities: ['播放源', '评论源', '歌词', '榜单/歌单'],
        version: '1.0.3',
        urls: sources('netease.js', '20261211d'),
    },
    {
        id: 'aggregator',
        platform: 'aggregator',
        name: '聚合增强包',
        desc: '不提供播放：QQ 音乐评论区（按歌名反查）、网易云歌手 1v1 写真/头像/专辑封面墙、网易云新碟速递。',
        abilities: ['评论源', '歌手写真', '新专辑'],
        version: '1.0.0',
        urls: sources('aggregator.js', '20261211a'),
    },
];

export function findPackage(id: string): ExtensionPackage | undefined {
    return EXTENSION_PACKAGES.find(item => item.id === id);
}
