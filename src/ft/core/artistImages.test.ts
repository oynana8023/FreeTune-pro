/**
 * 写真集跨插件回退：排序第一的插件没有 getArtistImages 时，要接着问下一个能取图的插件，
 * 而不是直接返回空（用户看到"写真集空"其实是用错人了）。
 */
const mockGetSorted = jest.fn();

jest.mock('@/compat/pluginManager', () => ({
    __esModule: true,
    default: {
        getSortedPluginsWithAbility: (...args: unknown[]) =>
            mockGetSorted(...args),
    },
}));

import { getArtistImages } from './artistImages';

function legacy(
    platform: string,
    methods: Record<string, unknown> | undefined,
) {
    return { hash: platform, instance: { platform }, methods };
}

describe('getArtistImages（多插件按能力回退）', () => {
    beforeEach(() => {
        mockGetSorted.mockReset();
    });

    it('第一个插件没有写真能力 → 用第二个插件', async () => {
        const first = { search: jest.fn() };
        const photo = jest.fn(async () => ({
            data: [{ id: 'p1', url: 'https://img/1.jpg', kind: 'photo' }],
        }));
        const second = {
            search: jest.fn(async () => ({ data: [{ id: 'artist-1', rawId: 'a1' }] })),
            getArtistImages: photo,
        };
        mockGetSorted.mockReturnValue([
            legacy('old-plugin', first),
            legacy('kugou-lite', second),
        ]);

        const images = await getArtistImages('林俊杰');

        expect(first.search).not.toHaveBeenCalled();
        expect(photo).toHaveBeenCalledTimes(1);
        expect(images[0]?.url).toBe('https://img/1.jpg');
    });

    it('第一个插件认了歌手但给不出图 → 换下一个，不返回空', async () => {
        const empty = {
            search: jest.fn(async () => ({ data: [{ id: 'a' }] })),
            getArtistImages: jest.fn(async () => ({ data: [] })),
        };
        const good = {
            search: jest.fn(async () => ({ data: [{ id: 'b' }] })),
            getArtistImages: jest.fn(async () => ({
                data: [{ id: 'x', url: 'https://img/2.jpg', kind: 'avatar' }],
            })),
        };
        mockGetSorted.mockReturnValue([
            legacy('p1', empty),
            legacy('p2', good),
        ]);

        const images = await getArtistImages('周杰伦');

        expect(empty.getArtistImages).toHaveBeenCalled();
        expect(good.getArtistImages).toHaveBeenCalled();
        expect(images[0]?.url).toBe('https://img/2.jpg');
    });

    it('所有插件都没写真能力 → 空数组，不报错', async () => {
        mockGetSorted.mockReturnValue([
            legacy('p1', { search: jest.fn() }),
        ]);
        await expect(getArtistImages('张三')).resolves.toEqual([]);
    });
});
