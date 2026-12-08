declare namespace IMv {
    /** MV 条目：保留音源原始字段（getVideoUrl 需要整份 videoItem 回传） */
    interface IMvItem {
        id: string;
        source?: string;
        rawId?: string | number;
        title: string;
        artist?: string;
        artwork?: string;
        duration?: number;
        playCount?: number;
        publishTime?: string;
        desc?: string;
        /** 归属歌曲（用于相关推荐/返回） */
        musicItem?: IMusic.IMusicItem;
        /** 音源原始对象，取播放地址时原样传回 */
        raw?: unknown;
    }
}
