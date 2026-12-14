/**
 * 「换源后的真实身份」独立成一层，不依赖原生模块。
 *
 * 起初这些都写在 player/store.ts 里，但 store 会 import 原生 AudioEngine，
 * 结果歌词模块一引它，单测环境就炸（TurboModule 不存在）。
 * 这里只依赖 jotai 与 uiMirror，歌词 / 评论都能安全引用。
 */
import { atom } from 'jotai';

import { publishToUi, readLatest } from '@/infra/uiMirror';

import type { MusicItem } from '@/types';

export const sourceOriginAtom = atom<{
    origin: string;
    swapped: boolean;
    /** 换源后实际出链方的封面（原平台封面 404 时顶上） */
    artwork?: string;
    /** 换源后实际出声那条在该平台的 id（歌词 / 评论直取用） */
    itemId?: string;
    /** id 是否属于严格同曲（相似歌兜底猜出来的为 false） */
    exact?: boolean;
} | null>(null);

export function setSourceOrigin(
    value: {
        origin: string;
        swapped: boolean;
        artwork?: string;
        itemId?: string;
        exact?: boolean;
    } | null,
): void {
    publishToUi(sourceOriginAtom, value);
}

/**
 * 把「原平台的歌」换成「实际出声的那条歌」，专供取词 / 取评论。
 *
 * 跨源兜底之后，用户听到的是别家的同曲，但 UI 里仍拿着原平台的条目。
 * 拿原平台的歌名去搜（现在的做法）只是猜：古典曲长标题、冷门曲、同名曲一律搜不准，
 * 于是「能播却没词、评论为空」。换源时我们已经知道那条歌在出链平台上的真实 id，
 * 这里把它拼回条目上，插件就能按 id 直取。
 *
 * 只在 id 属于严格同曲（exact !== false）时替换；相似歌兜底猜出来的 id 不能当身份用。
 */
/**
 * 当前出声是不是「近似曲」（换源时只找到相似而非同一首）。
 *
 * 这种时候音频本身就是另一首歌，词/评论都不该给——给了就是「唱的这首、显示那首」。
 */
export function isApproximateSource(): boolean {
    const origin = readLatest(sourceOriginAtom);
    return origin?.swapped === true && origin.exact === false;
}

export function effectiveSourceItem(item: MusicItem): MusicItem {
    const origin = readLatest(sourceOriginAtom);
    if (!origin?.swapped || !origin.itemId || origin.exact === false) {
        return item;
    }
    const id = origin.itemId;
    switch (origin.origin) {
        case 'netease':
            return {
                ...item,
                // 插件按 `netease:<id>` 前缀直连，不再走歌名搜索
                id: `netease:${id}` as MusicItem['id'],
                rawId: id,
                neId: id,
            } as MusicItem;
        case 'kugou':
            return {
                ...item,
                id: `kugou-lite:${id}` as MusicItem['id'],
                rawId: id,
                khash: id,
            } as MusicItem;
        default:
            return item;
    }
}
