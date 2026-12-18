import type { RawLyric } from './lyric';
import type { MediaBase } from './media';

/** 音质档位 */
export type QualityKey = 'low' | 'standard' | 'high' | 'super';

/** 单音质音源（getMediaSource 返回 / MusicItem.source 内嵌） */
export interface MediaSource {
    url?: string;
    headers?: Record<string, string>;
    userAgent?: string;
    quality?: QualityKey;
    size?: number;
    /** URL 复用 TTL（秒）；getMediaSource 结果用，替代插件级 cacheControl，JS mediaCache 据此判过期 */
    maxAge?: number;
    /**
     * 这条链真正由哪一家出（`netease` / `kugou` / `qq` …）。
     * 跨源兜底时插件自己最清楚，App 侧的 upstreamSourceOf 只看条目来源会误标成原平台。
     */
    originSource?: string;
    /** 插件是否为了拿到链而换了源（跨源兜底 / 同名严格匹配命中） */
    swapped?: boolean;
    /** 换源后实际出链那首歌的封面（原平台封面 404 时播放页用它顶上） */
    originArtwork?: string;
    /**
     * 换源后**实际出声那首歌**在该平台里的 id（netease 就是纯数字 id，kugou 是 hash）。
     * 歌词 / 评论必须认它：拿原平台的歌名去搜只是猜，古典曲和冷门曲一律搜不准。
     */
    originId?: string;
    /** 实际出声平台的条目 id 是否可直接用（相似歌兜底猜出来的不算，别拿去取词） */
    originExact?: boolean;
}

/**
 * 歌曲 DTO：插件返回的不可变快照
 * 内部态（排序 / 下载 / 关联歌词）另存 MediaMeta side-table，禁 mutate 到本对象
 * 跨端共享核心：字段名与桌面版 / 插件生态 wire 契约一致
 */
export interface MusicItem extends MediaBase {
    title: string;
    artist: string;
    album: string;
    artwork: string;
    /** 时长（秒） */
    duration: number;
    alias?: string;
    /** 兜底音源 URL */
    url?: string;
    /** 多音质音源映射 */
    source?: Partial<Record<QualityKey, MediaSource>>;
    /** 音质档位元信息 */
    qualities?: Partial<
        Record<QualityKey, { url?: string; size?: string | number }>
    >;
    lyric?: RawLyric;
    /** @deprecated 用 lyric */
    lrc?: string;
    /** @deprecated 用 lyric */
    rawLrc?: string;
    /**
     * 付费类型：1 = 付费/VIP，其余（0/缺省）= 免费或未知。
     * 由音源条目自带（对齐桌面版 `payType !== 1` 口径），列表期据此过滤付费曲。
     */
    payType?: number;
    /** 是否为 30 秒试听片段（非完整源）。二期由插件在条目层下发 */
    trial?: boolean;
    /** 试听片段时长（秒），配合 trial 使用 */
    trialSeconds?: number;
    /** 是否必须登录才能听完整曲。二期由插件在条目层下发 */
    loginRequired?: boolean;
}

/** 歌词搜索结果项：一首歌 + 命中的原始歌词文本（媒体实体，≈ MusicItem） */
export interface LyricItem extends MusicItem {
    rawLrcTxt?: string;
}
