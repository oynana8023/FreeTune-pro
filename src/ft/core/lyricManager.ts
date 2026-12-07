/**
 * 歌词门面（FT 页面唯一入口）
 *
 * 【为什么改成门面】这里原来是一套**独立的取词 + 解析实现**：自己调
 * plugin.getLyric、自己 searchSimilarLyric、自己 LyricParser，再单独发布
 * loading / lyrics 状态。上游 `@/core/lyric` 同时也有一套完整的取词链路，
 * 结果是同一个 App 里跑着两条歌词管线：
 *   1. 编辑歌词页读 core/lyric（有词）；播放页读本模块（一直「加载中」）。
 *   2. core/lyric 驱动桌面悬浮歌词，本模块驱动我们自研的桌面歌词卡，
 *      两张卡同时贴在桌面上——即用户截图里的「两套歌词」。
 * 所以这里不再取词、不再解析，只把 core/lyric 的状态映射成 FT 组件认识的
 * 形状（IParsedLrcItem），保证全 App 只有一份歌词真相。
 */
import { getDefaultStore } from "jotai";

import { lyric, useCurrentLyricLine, useLyric } from "@/core/lyric";
import { currentLineAtom, lyricAtom } from "@/core/lyric/store";

import type { LyricState } from "@/core/lyric";
import type { LyricLine, MusicItem } from "@/types";
import type { IParsedLrcItem } from "@ft/utils/lrcParser";

interface ILyricState {
    loading: boolean;
    lyrics: IParsedLrcItem[];
    hasTranslation: boolean;
    meta?: Record<string, string>;
}

/** core 的行 → FT 组件认识的行（字段名不同，时间单位都是秒） */
function toParsedItems(lines: LyricLine[]): IParsedLrcItem[] {
    return lines.map((line, index) => ({
        time: line.time,
        lrc: line.text,
        translation: line.translation,
        index,
    }));
}

function toParsedItem(line: LyricLine, index: number): IParsedLrcItem {
    return {
        time: line.time,
        lrc: line.text,
        translation: line.translation,
        index,
    };
}

function toLyricState(state: LyricState): ILyricState {
    return {
        // 有词就不算 loading：core 在「已解析出行」时会把 status 切成 loaded，
        // 但万一取词与切歌交错出现 loaded + 空行，也不让页面卡在转圈上
        loading: state.status === "loading" && state.lines.length === 0,
        lyrics: toParsedItems(state.lines),
        hasTranslation: state.hasTranslation,
        meta: state.meta as Record<string, string>,
    };
}

class LyricFacade {
    /** 保留旧接口形状：依赖由 core/lyric 在引擎装配阶段注入，这里无需接 */
    injectDependencies(..._deps: unknown[]): void {}

    /** 保留旧接口形状：core/lyric.setup 由上游 bootstrap 调用 */
    setup(): void {}

    get lyricState(): ILyricState {
        return toLyricState(getDefaultStore().get(lyricAtom));
    }

    get currentLyricItem(): IParsedLrcItem | null {
        const active = getDefaultStore().get(currentLineAtom);
        return active.line ? toParsedItem(active.line, active.index) : null;
    }

    /** 关联歌词：把搜索到的另一首（source）作为当前歌（target）的歌词来源 */
    associateLyric(
        musicItem: unknown,
        linkToMusicItem: unknown,
    ): Promise<boolean> {
        return lyric.associateLyric(
            musicItem as unknown as MusicItem,
            linkToMusicItem as unknown as MusicItem,
        );
    }

    /** 解除关联 / 恢复默认歌词：一并清掉用户自定义的那份 */
    unassociateLyric(musicItem: unknown): Promise<void> {
        return lyric.resetLyric(musicItem as unknown as MusicItem);
    }

    /** 手动时间轴偏移（秒）；正值=提前 */
    updateLyricOffset(musicItem: unknown, offset: number): void {
        void musicItem;
        lyric.commitLyricOffset(offset);
    }

    /**
     * 写入本地自定义歌词（原文 / 译文两轨）
     * core 的自定义词是「原文 + 译文」整体一份，另一轨必须从当前生效的词里取，
     * 否则单独改译文会把原文冲掉
     */
    async uploadLocalLyric(
        musicItem: unknown,
        lyricContent: string,
        type: "raw" | "translation" = "raw",
    ): Promise<void> {
        const current = await lyric
            .getEffectiveLyric(musicItem as unknown as MusicItem)
            .catch(() => null);
        const existing = current?.text ?? null;

        const text =
            type === "raw"
                ? { rawLrc: lyricContent, translation: existing?.translation }
                : { rawLrc: existing?.rawLrc ?? "", translation: lyricContent };

        if (!text.rawLrc.trim()) {
            return;
        }

        await lyric.setCustomLyric(musicItem as unknown as MusicItem, text);
    }

    /** 删除本地自定义歌词 → 回落插件默认词 */
    removeLocalLyric(musicItem: unknown): Promise<void> {
        return lyric.resetLyric(musicItem as unknown as MusicItem);
    }

    /** 保留旧接口：状态由 core/lyric 自行刷新，这里无需动作 */
    refreshLyric(): void {}
}

const lyricManager = new LyricFacade();
export default lyricManager;

export const useLyricState = (): ILyricState => toLyricState(useLyric());

export const useCurrentLyricItem = (): IParsedLrcItem | null => {
    const active = useCurrentLyricLine();
    return active.line ? toParsedItem(active.line, active.index) : null;
};
