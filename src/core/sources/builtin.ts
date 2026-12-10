/**
 * 内置音源（不依赖插件）：公共音源网关 + 网易云曲库。
 *
 * 起因：插件侧 QQ 取链要靠匿名 vkey，实测大面积 `unavailable`；后台连播时一首首都断，
 * 它不是“某首歌缺源”，而是整条源不可用。这里把 QQ 从解析链里摘掉，
 * 改用「按歌名搜索 → 严格匹配歌手/标题 → 取链」的通用路径，宁可本曲无源也不换歌手。
 */
import { delay, withTimeout } from '@/infra/timer';
import { StreamType } from '@/native/audioEngine';
import { pickSameSongStrict } from '@/utils/media';

import type { ResolvedSource } from '@/core/player/sourceCache';
import type { MusicItem, QualityKey } from '@/types';

/** 网关地址：GD Studio 的公共接口，返回 JSON（搜索 / 取链 / 封面 / 歌词） */
const API_BASE = 'https://music-api.gdstudio.xyz/api.php';
/** 一次搜索取多少条候选：多取几条才能让「歌手必须一致」的严格匹配有挑的余地 */
const SEARCH_COUNT = 12;
/** 单次请求超时（网关偶发 503，不能让它吃掉整个解析预算） */
const REQUEST_TIMEOUT_MS = 8000;
/** 重试节奏：先直连，失败再等 600ms 重试一次；仍失败就判定本次无源 */
const RETRY_DELAYS_MS = [0, 600];

/**
 * 由内置音源接管的平台：QQ 已从解析链移除。
 * 只有明确不可用的平台才放进来；能用的插件平台继续走插件，别抢。
 */
export const BUILTIN_TAKEOVER_PLATFORMS: ReadonlySet<string> = new Set(['qq']);

export function isBuiltinHandledPlatform(platform: string): boolean {
    return BUILTIN_TAKEOVER_PLATFORMS.has(platform);
}

interface ApiSearchRow {
    id?: string;
    name?: string;
    artist?: string[];
    album?: string;
    pic_id?: string;
    url_id?: string;
}

interface ApiUrlRow {
    url?: string;
    br?: number;
    size?: number;
}

/** 带超时与一次重试的 GET JSON；任何异常都收敛成 null（解析链不能被网关抖动炸掉） */
async function apiGet<T>(params: Record<string, string>): Promise<T | null> {
    const query = new URLSearchParams(params).toString();
    for (const wait of RETRY_DELAYS_MS) {
        if (wait > 0) {
            await delay(wait);
        }
        try {
            const response = await withTimeout(
                fetch(`${API_BASE}?${query}`, {
                    headers: { Accept: 'application/json' },
                }),
                REQUEST_TIMEOUT_MS,
            );
            if (!response.ok) {
                continue;
            }
            const json = (await response.json()) as unknown;
            if (json) {
                return json as T;
            }
        } catch {
            // 超时 / 连接失败 / JSON 解析失败：换下一次尝试
        }
    }
    return null;
}

/** 搜索行 → 匹配用 MusicItem（platform 记实际出链方，便于来源标注） */
function toCandidate(row: ApiSearchRow): MusicItem | null {
    const id = typeof row.id === 'string' ? row.id : '';
    const title = typeof row.name === 'string' ? row.name : '';
    if (!id || !title) {
        return null;
    }
    return {
        platform: 'netease',
        id,
        title,
        // 多歌手统一成 App 内的顿号写法，严格匹配按整串比较
        artist: Array.isArray(row.artist) ? row.artist.join('、') : '',
        album: row.album,
    } as MusicItem;
}

/** 搜不到原版时的退一步关键词：去掉括号里的版本说明（Live / 伴奏 / 修复版…），仍然严格匹配歌手 */
const BRACKET_SUFFIX_RE = /[（(【]\s*[^)）】]*[)）】]/g;

function stripBracketSuffix(title: string): string {
    const stripped = title.replace(BRACKET_SUFFIX_RE, ' ').replace(/\s+/g, ' ').trim();
    return stripped === '' ? title : stripped;
}

/** 按歌名 + 歌手严格匹配出同一位歌手的同首歌，再取直链 */
export async function resolveBuiltinSource(
    item: MusicItem,
    quality: QualityKey,
): Promise<ResolvedSource | null> {
    const keyword = (item.title ?? '').trim();
    if (!keyword) {
        return null;
    }
    async function searchPicked(name: string): Promise<MusicItem | null> {
        const rows = await apiGet<ApiSearchRow[]>({
            types: 'search',
            source: 'netease',
            name,
            count: String(SEARCH_COUNT),
            pages: '1',
        });
        if (!Array.isArray(rows)) {
            return null;
        }
        const candidates = rows
            .map(toCandidate)
            .filter((row): row is MusicItem => row !== null);
        return pickSameSongStrict(item, candidates);
    }

    let picked = await searchPicked(keyword);
    if (!picked) {
        // 「唯一 (女生治愈版)」这类带版本后缀的曲名，曲库里只存在无后缀版本：退一步再搜一次
        const plain = stripBracketSuffix(keyword);
        if (plain !== keyword) {
            picked = await searchPicked(plain);
        }
    }
    if (!picked) {
        // 搜不到同一位歌手的同首歌就认无源：不拿同名不同人的版本顶上
        return null;
    }
    const urlRow = await apiGet<ApiUrlRow>({
        types: 'url',
        source: 'netease',
        id: picked.id,
    });
    const url = urlRow && typeof urlRow.url === 'string' ? urlRow.url : '';
    if (!url) {
        return null;
    }
    return {
        source: { url },
        streamType: StreamType.Progressive,
        quality,
        originSource: 'netease',
        // 原平台不是网易云即视为换源，播放页会据此标注
        swapped: item.platform !== 'netease',
    };
}
