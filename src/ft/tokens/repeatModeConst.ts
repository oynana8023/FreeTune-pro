export enum MusicRepeatMode {
    /** 随机播放 */
    SHUFFLE = "SHUFFLE",
    /** 列表循环 */
    QUEUE = "QUEUE",
    /** 单曲循环 */
    SINGLE = "SINGLE",
}


export default {
    [MusicRepeatMode.QUEUE]: {
        icon: "repeat-song-1",
        textKey: "repeat.queue",
    },
    [MusicRepeatMode.SINGLE]: {
        icon: "repeat-song",
        textKey: "repeat.single",
    },
    [MusicRepeatMode.SHUFFLE]: {
        icon: "shuffle",
        textKey: "repeat.shuffle",
    },
} as const;
