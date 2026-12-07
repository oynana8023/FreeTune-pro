declare namespace IMusic {
    export interface IMusicItemBase extends ICommon.IMediaBase {
        /** 其他属性 */
        [k: keyof IMusicItem]: IMusicItem[k];
    }

    /** 音质 */
    export type IQualityKey = "low" | "standard" | "high" | "super";
    export type IQuality = Record<
        IQualityKey,
        {
            url?: string;
            size?: string | number;
        }
    >;

    // 音源定义
    export interface IMediaSource {
        headers?: Record<string, string>;
        /** 兜底播放 */
        url?: string;
        /** UA */
        userAgent?: string;
        /** 音质 */
        quality?: IMusic.IQualityKey;
        /** 大小 */
        size?: number;
    }

    /**
     * 曲目类型：直接以上游 MusicItem 为骨架（换引擎后全链路同构）。
     * 旧代码里的少量内部字段在此显式补充，避免散落的索引签名导致与上游类型互不兼容。
     */
    export type IMusicItem = import("@/types").MusicItem & {
        /** 本地歌词缓存（mediaMeta / localLyric 侧写入） */
        $localLyric?: ILyric.ILyricSource;
    };

    export interface IMusicItemCache extends IMusicItem {
        $localLyric?: ILyric.ILyricSource;
    }
}
