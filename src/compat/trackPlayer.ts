/**
 * FreeTune 表层兼容层：TrackPlayer
 *
 * 目的：让 1.0.3.x 时代的表层代码 `import TrackPlayer from '@/core/trackPlayer'`
 * 在不改动业务语义的前提下落在上游 Player（IPlayer + jotai store）上。
 *
 * 设计约束：
 * 1. 命令式读（回调里取快照）→ 直接读 store 快照，等价于原来的属性读取；
 * 2. 响应式读（渲染要跟着变）→ **不要**用这里的快照，改用 `@/core/player/hooks`
 *    的 useCurrentMusic / usePlaybackState / useProgress，否则不会重渲；
 * 3. 事件订阅 → 上游没有 RNTP 事件总线，Remote* 已由原生 SessionCallback 接管，
 *    这里只保留非 React 场景订阅当前曲 / 播放状态的薄封装。
 */
import { TrackPlayerEvents } from '@ft/core.defination/trackPlayer';
import EventEmitter from '@ft/utils/eventBus';
import { getDefaultStore } from 'jotai';

import {
    player,
    usePlaybackState as _usePlaybackState,
    currentMusicAtom,
    playbackStateAtom,
    progressAtom,
    queueAtom,
    repeatModeAtom,
} from '@/core/player';
import { PlaybackState, PlaybackState as _PS } from '@/native/audioEngine';

import type { RepeatMode } from '@/core/player';
import type { MusicItem } from '@/types';

const store = getDefaultStore();

/**
 * 旧代码用 TrackPlayer.on(事件, cb) 订阅播放变化（EventEmitter 形态）。
 * 上游没有事件总线，这里用 store 订阅转发成同样的三个事件，语义保持一致。
 */
const bus = new EventEmitter<{
    [TrackPlayerEvents.PlayEnd]: () => void;
    [TrackPlayerEvents.CurrentMusicChanged]: (item: MusicItem | null) => void;
    [TrackPlayerEvents.ProgressChanged]: (p: {
        position: number;
        duration: number;
    }) => void;
}>();

let busWired = false;
function wireBus() {
    if (busWired) return;
    busWired = true;
    store.sub(currentMusicAtom, () => {
        bus.emit(
            TrackPlayerEvents.CurrentMusicChanged,
            store.get(currentMusicAtom) as never,
        );
    });
    store.sub(progressAtom, () => {
        const p = store.get(progressAtom);
        bus.emit(TrackPlayerEvents.ProgressChanged, {
            position: p.position,
            duration: p.duration,
        } as never);
    });
}
wireBus();

/** 与 FreeTune 旧枚举名对齐（旧代码里用的是字符串，这里保证比较可用） */
export const PlaybackStateCompat = PlaybackState;

function readCurrentMusic(): MusicItem | null {
    return store.get(currentMusicAtom);
}

const trackPlayerCompat = {
    // —— 事件订阅（旧 EventEmitter 形态）——
    on(event: string, cb: (...args: unknown[]) => void) {
        (bus as any).on(event, cb);
        return trackPlayerCompat;
    },
    off(event: string, cb?: (...args: unknown[]) => void) {
        (bus as any).off(event, cb);
        return trackPlayerCompat;
    },
    emitPlayEnd() {
        (bus as any).emit(TrackPlayerEvents.PlayEnd, undefined);
    },

    // —— 命令式快照读取 ——
    get currentMusic(): MusicItem | null {
        return readCurrentMusic();
    },

    get playList(): readonly MusicItem[] {
        return store.get(queueAtom);
    },

    get maxMusicQueueLength(): number {
        return 10000;
    },

    /** 旧 API：队列中的上一首/下一首（供播放条左右切换预览） */
    get previousMusic(): MusicItem | null {
        const current = readCurrentMusic();
        if (!current) return null;
        const queue = store.get(queueAtom);
        const index = queue.findIndex(
            it => it.id === current.id && it.platform === current.platform,
        );
        if (index <= 0) return null;
        return queue[index - 1] ?? null;
    },

    get nextMusic(): MusicItem | null {
        const current = readCurrentMusic();
        if (!current) return null;
        const queue = store.get(queueAtom);
        const index = queue.findIndex(
            it => it.id === current.id && it.platform === current.platform,
        );
        if (index === -1 || index >= queue.length - 1) return null;
        return queue[index + 1] ?? null;
    },

    get repeatMode(): RepeatMode {
        return store.get(repeatModeAtom);
    },

    getPlaybackState(): PlaybackState {
        return store.get(playbackStateAtom);
    },

    /** 旧返回 { position, duration }，上游是 { position, duration, buffered }，超集兼容 */
    getProgress() {
        const p = store.get(progressAtom);
        return { position: p.position, duration: p.duration };
    },

    isPlaying(): boolean {
        return store.get(playbackStateAtom) === PlaybackState.Playing;
    },

    // —— 播放控制（1:1 语义）——
    async setupPlayer(): Promise<void> {
        await player.setup();
    },

    async play(item?: MusicItem): Promise<void> {
        await player.play(item);
    },

    async pause(): Promise<void> {
        await player.pause();
    },

    async togglePlay(): Promise<void> {
        await player.togglePlayback();
    },

    /** 旧：整表替换并播放其中一首 → 上游 replaceQueueAndPlay */
    async playWithReplacePlayList(
        item: MusicItem,
        list: readonly MusicItem[],
    ): Promise<void> {
        await player.replaceQueueAndPlay(item, list);
    },

    async skipToNext(): Promise<void> {
        await player.skipToNext();
    },

    async skipToPrevious(): Promise<void> {
        await player.skipToPrevious();
    },

    /** 旧接口传秒 */
    async seekTo(seconds: number): Promise<void> {
        await player.seekTo(seconds);
    },

    async toggleRepeatMode(): Promise<void> {
        await player.toggleRepeatMode();
    },

    async setRepeatMode(mode: RepeatMode): Promise<void> {
        await player.setRepeatMode(mode);
    },

    async setRate(rate: number): Promise<void> {
        await player.setPlaybackRate(rate);
    },

    // —— 队列 ——
    async add(item: MusicItem | MusicItem[]): Promise<void> {
        await player.enqueue(item);
    },

    async addNext(item: MusicItem | MusicItem[]): Promise<void> {
        await player.enqueueNext(item);
    },

    async setQueue(items: readonly MusicItem[]): Promise<void> {
        await player.playAll(items);
    },

    async remove(item: MusicItem): Promise<void> {
        await player.removeFromQueue(item);
    },

    /** 旧 API：清空播放列表 */
    async clearPlayList(): Promise<void> {
        await player.clearQueue();
    },

    /** 旧 API：切换当前曲目音质（写入偏好，重载当前音源） */
    async changeQuality(quality: string): Promise<void> {
        await player.setPreferredQuality(quality as never);
        const current = readCurrentMusic();
        // 音质变了要重新取流：上游 play(item) 会按新偏好重解析
        if (current) await player.play(current);
    },

    /** 旧 reset：清队列并停止 */
    async reset(): Promise<void> {
        await player.clearQueue();
    },

    // —— 已废弃语义（保留占位，调用处必须改造，见 docs/1040-mapping.md 标红项）——
    /** @deprecated 上游按需解析音源，不需要预置 fake url；调用处改为直接 play() */
    fakeAudioUrl: '',
    /** @deprecated 上游元数据由 mediaMeta 统一维护，不再单独写 track 元数据 */
    async updateMetadataForTrack(): Promise<void> {},
    /** @deprecated 上游无 sourceCacheTTL 概念，缓存由 sourceCache 统一管理 */
    sourceCacheTTL: 0,
    /** @deprecated 上游播放器未暴露音量控制，需要调音量请走系统侧或后续补原生方法 */
    async setVolume(): Promise<void> {},
};

export default trackPlayerCompat;
export type TrackPlayerCompat = typeof trackPlayerCompat;

// ─────────────────────────── 反应式 hooks（表层渲染用） ───────────────────────────
// 旧代码从 core/trackPlayer 里 import 这些 hook；这里直接转上游 hooks，订阅语义一致。
export {
    useCurrentMusic,
    useQueue as usePlayList,
    useRepeatMode,
    usePlaybackState,
    useProgress,
    usePreferredQuality as useMusicQuality,
    useSourceOrigin,
} from '@/core/player';

/** 旧 useMusicState：只取播放态枚举 */
export function useMusicState(): _PS {
    return _usePlaybackState();
}

/** 旧 `State` 枚举的别名导出 */
export const MusicState = _PS;
