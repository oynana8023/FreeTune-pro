/**
 * 插件方法名别名表（纯数据叶子）：归口 canonical 方法 → 老插件旧方法名。
 * 供 core/plugin 规范化与 compat 能力探测共用；不引任何 core 类型，保持 utils 叶子可独立复用。
 */
export const DEPRECATED_METHOD_FALLBACKS: Readonly<Record<string, string>> = {
    getPlaylistInfo: 'getMusicSheetInfo',
    importPlaylist: 'importMusicSheet',
    getRecommendPlaylistTags: 'getRecommendSheetTags',
    getRecommendPlaylistsByTag: 'getRecommendSheetsByTag',
};
