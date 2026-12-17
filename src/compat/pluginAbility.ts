/**
 * 插件能力判定（纯函数，无 RN 依赖，便于单测）
 *
 * 背景：sandbox 探测插件时，只把 deprecated 旧方法名折算成上游规范名写进 supportedMethods。
 * 旧页面却仍拿旧方法名当「能力」查（如 getRecommendSheetsByTag），
 * 不翻译就永远匹配不到，页面会误报「没有支持该功能的插件」。
 */
import { DEPRECATED_METHOD_FALLBACKS } from '@/utils/pluginMethodAliases';

/** 旧插件（FreeTune 生态）里表达「导入歌单」的方法名，任一声明即视为具备该能力 */
export const LEGACY_IMPORT_METHODS = [
    'importMusicSheet',
    'importPlaylist',
    'importMusicItem',
] as const;

/** 旧方法名 → 上游规范方法名 */
const LEGACY_TO_CANONICAL: ReadonlyMap<string, string> = new Map(
    Object.entries(DEPRECATED_METHOD_FALLBACKS).map(([canonical, legacy]) => [
        legacy,
        canonical,
    ]),
);

/**
 * 能力 token → 支撑方法 的补判。
 * 上游 capabilities.ts 已内置同一张表，这里只处理「旧代码按方法名当能力用」的情况。
 */
export function capabilityImpliedBy(
    ability: string,
    methods: ReadonlySet<string>,
): boolean {
    switch (ability) {
        case 'play':
            return methods.has('getMediaSource');
        case 'lyric':
            return methods.has('getLyric');
        case 'topList':
            return (
                methods.has('getTopLists') || methods.has('getTopListDetail')
            );
        case 'recommend':
            return (
                methods.has('getRecommendPlaylistTags') ||
                methods.has('getRecommendPlaylistsByTag')
            );
        case 'album':
            return methods.has('getAlbumInfo');
        case 'artist':
            return methods.has('getArtistWorks');
        case 'search':
            return methods.has('search');
        default:
            return methods.has(ability);
    }
}

/** 能力判定：兼容旧方法名、能力 token、导入歌单三别名 */
export function hasPluginAbility(
    ability: string,
    methods: ReadonlySet<string>,
): boolean {
    if (
        ability === 'importMusicSheet' &&
        LEGACY_IMPORT_METHODS.some(m => methods.has(m))
    ) {
        return true;
    }
    const canonical = LEGACY_TO_CANONICAL.get(ability) ?? ability;
    return (
        methods.has(canonical) ||
        methods.has(ability) ||
        capabilityImpliedBy(canonical, methods)
    );
}
