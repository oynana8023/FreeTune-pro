import { PlaybackState } from '@/native/audioEngine';

/**
 * 音乐是否处于停止状态（对齐旧 RNTP 语义：非 playing 即视为暂停）
 */
export const musicIsPaused = (state: PlaybackState | undefined) =>
    state !== PlaybackState.Playing;

/**
 * 音乐是否处于缓冲中状态
 */
export const musicIsBuffering = (state: PlaybackState | undefined) =>
    state === PlaybackState.Loading || state === PlaybackState.Buffering;
