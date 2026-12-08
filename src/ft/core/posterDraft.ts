/**
 * 海报草稿（跨页面共享）
 *
 * 歌词选择页、写真选择页是独立路由页，选完要回填到海报面板；
 * 路由参数只能向前传，回填只能靠一个进程内 store。按「歌曲键」分仓，
 * 切歌不会污染上一首的选择。
 */
import { atom, getDefaultStore } from "jotai";

export type PosterLayout = "vertical" | "horizontal";
export type PosterEffect = "none" | "shadow" | "outline" | "glow";
export type PosterFont = "system" | "serif" | "mono";

export interface IPosterOptions {
    layout: PosterLayout;
    font: PosterFont;
    /** 相对基准字号的比例：0.8 / 1 / 1.15 / 1.3 */
    fontScale: number;
    /** 文字整体不透明度 0.5~1 */
    textOpacity: number;
    effect: PosterEffect;
    /** 底图不透明度 0.3~1 */
    bgOpacity: number;
    /** 底图模糊半径（dp）0~24 */
    blur: number;
    /** 暗角遮罩强度 0~0.6 */
    mask: number;
}

export interface IPosterDraft {
    lyrics: string[];
    /** 用户手动选定的底图；空表示用自动解析的第一张 */
    bgUrl?: string;
    options: IPosterOptions;
}

export const DEFAULT_POSTER_OPTIONS: IPosterOptions = {
    layout: "vertical",
    font: "serif",
    fontScale: 1,
    textOpacity: 1,
    effect: "shadow",
    bgOpacity: 1,
    blur: 0,
    mask: 0.35,
};

export const posterDraftsAtom = atom<Record<string, IPosterDraft>>({});

export const songKeyOf = (item?: IMusic.IMusicItem | null) =>
    item ? `${item.platform}:${item.id}` : "__global__";

export function readPosterDraft(key: string): IPosterDraft {
    const drafts = getDefaultStore().get(posterDraftsAtom);
    return (
        drafts[key] ?? {
            lyrics: [],
            options: DEFAULT_POSTER_OPTIONS,
        }
    );
}

export function writePosterDraft(key: string, patch: Partial<IPosterDraft>) {
    const store = getDefaultStore();
    const drafts = store.get(posterDraftsAtom);
    const prev: IPosterDraft =
        drafts[key] ?? { lyrics: [], options: DEFAULT_POSTER_OPTIONS };
    store.set(posterDraftsAtom, {
        ...drafts,
        [key]: {
            ...prev,
            ...patch,
            options: { ...prev.options, ...(patch.options ?? {}) },
        },
    });
}
