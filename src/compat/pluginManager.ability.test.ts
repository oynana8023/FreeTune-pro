import { hasPluginAbility } from './pluginAbility';

describe('hasPluginAbility：能力判定兼容旧方法名', () => {
    it('旧名 getRecommendSheetsByTag 能匹配到规范名', () => {
        const methods = new Set([
            'search',
            'getRecommendPlaylistTags',
            'getRecommendPlaylistsByTag',
        ]);
        expect(hasPluginAbility('getRecommendSheetsByTag', methods)).toBe(true);
        expect(hasPluginAbility('getRecommendSheetTags', methods)).toBe(true);
    });

    it('旧名 getMusicSheetInfo 能匹配 getPlaylistInfo', () => {
        const methods = new Set(['getPlaylistInfo']);
        expect(hasPluginAbility('getMusicSheetInfo', methods)).toBe(true);
    });

    it('能力 token 仍然生效', () => {
        const methods = new Set(['getTopLists']);
        expect(hasPluginAbility('topList', methods)).toBe(true);
        expect(hasPluginAbility('recommend', methods)).toBe(false);
    });

    it('旧导入歌单三别名', () => {
        expect(hasPluginAbility('importMusicSheet', new Set(['importMusicSheet']))).toBe(true);
        expect(
            hasPluginAbility('importMusicSheet', new Set(['importPlaylist'])),
        ).toBe(true);
        expect(hasPluginAbility('importMusicSheet', new Set(['search']))).toBe(false);
    });
});
