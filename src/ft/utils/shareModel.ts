/**
 * 分享产物的纯逻辑（海报文案裁切 / 歌单快照序列化）
 *
 * 这两块原来写死在面板组件里，只有上真机点一遍才知道对不对。
 * 抽出来集中放这里：入参是普通数据、不碰 RN，可单测锁住「截断不溢出」「快照不含曲目内容」这类契约。
 */

/** 海报画布尺寸（900×1200，分享到微信/相册纵版刚好） */
export const POSTER_W = 900;
export const POSTER_H = 1200;

/** 标题按字符截断：SVG 文本没有自动换行，宁可加省略号也不让它顶出画布 */
export const POSTER_TITLE_MAX = 16;
/** 歌词最多取几行 */
export const POSTER_LYRIC_MAX_LINES = 6;
/** 歌词每行最多几个字 */
export const POSTER_LYRIC_MAX_CHARS = 12;

export function clampPosterTitle(text: string, max = POSTER_TITLE_MAX): string {
    return text.length > max ? `${text.slice(0, max)}…` : text;
}

/**
 * 歌词裁切：先 trim 掉空行（LRC 里常见），再限量、再按字数截断。
 * 顺序不能反——先截断会把空行也算进 6 行里，海报上就少了两句词。
 */
export function clampPosterLyric(
    lines?: readonly string[] | null,
    maxLines = POSTER_LYRIC_MAX_LINES,
    maxChars = POSTER_LYRIC_MAX_CHARS,
): string[] {
    if (!lines?.length) {
        return [];
    }
    return lines
        .map(line => line.trim())
        .filter(Boolean)
        .slice(0, maxLines)
        .map(line => (line.length > maxChars ? `${line.slice(0, maxChars)}…` : line));
}

/** 歌单批量选择的键：平台 + id，跨源同名歌单不会串选 */
export function sheetSelectionKey(item: { platform: string; id: string | number }): string {
    return `${item.platform}@${item.id}`;
}

export interface IPlaylistSnapshotItem {
    platform: string;
    id: string | number;
    title?: string;
    artwork?: string;
    coverImg?: string;
    worksNum?: number;
}

export interface IPlaylistSnapshot {
    app: string;
    version: number;
    exportedAt: string;
    playlists: Array<{
        platform: string;
        id: string | number;
        title: string;
        artwork: string;
        musicCount: number;
    }>;
}

/**
 * 歌单快照：只带身份与展示信息，**不带曲目内容**。
 * 曲目可能上千条，带上会让文件从几 KB 涨到十几 MB，分享面板直接卡住；
 * 这份文件是给人看/做备份索引的，不是完整备份格式（完整备份另有 backup 模块）。
 */
export function buildPlaylistSnapshot(
    items: readonly IPlaylistSnapshotItem[],
    isSelected: (item: IPlaylistSnapshotItem) => boolean,
    exportedAt: string,
    appName = "FreeTune",
    version = 1,
): IPlaylistSnapshot {
    return {
        app: appName,
        version,
        exportedAt,
        playlists: items
            .filter(isSelected)
            .map(it => ({
                platform: it.platform,
                id: it.id,
                title: it.title ?? "",
                artwork: it.artwork ?? it.coverImg ?? "",
                musicCount: it.worksNum ?? 0,
            })),
    };
}

/** 落盘用的字符串形态：2 空格缩进，便于人耳/编辑器直接看 */
export function serializePlaylistSnapshot(snapshot: IPlaylistSnapshot): string {
    return JSON.stringify(snapshot, null, 2);
}
