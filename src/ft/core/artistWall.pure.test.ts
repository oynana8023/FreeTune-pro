import {
    ARTIST_KEYWORDS,
    batchKeywords,
    dedupeArtists,
    normalizeArtist,
    pickArtistBatch,
} from './artistWall.pure';

function makeArtist(
    id: string,
    overrides: Partial<IArtist.IArtistItemBase> = {},
): IArtist.IArtistItemBase {
    return {
        name: `Artist${id}`,
        id,
        platform: 'test',
        avatar: '',
        worksNum: 0,
        ...overrides,
    } as IArtist.IArtistItemBase;
}

describe('artistWall.pure', () => {
    it('关键词池非空，批次切片按轮换循环取词', () => {
        expect(ARTIST_KEYWORDS.length).toBeGreaterThan(0);
        const first = batchKeywords(0, 5);
        expect(first).toHaveLength(5);
        const next = batchKeywords(1, 5);
        expect(next[0]).not.toBe(first[0]);
    });

    it('批次越界从头轮换，不返回空', () => {
        const words = batchKeywords(99, 5);
        expect(words).toHaveLength(5);
    });

    it('保序去重歌手卡片', () => {
        const list = [
            makeArtist('1'),
            makeArtist('2'),
            makeArtist('1'),
            makeArtist('3'),
        ];
        expect(dedupeArtists(list).map(a => a.id)).toEqual(['1', '2', '3']);
    });

    it('分批截断到上限，不丢元素总数', () => {
        const list = Array.from({ length: 25 }, (_, i) => makeArtist(`${i}`));
        const batch = pickArtistBatch(list, 20, () => 0.5);
        expect(batch).toHaveLength(20);
    });

    it('空列表安全返回空', () => {
        expect(pickArtistBatch([], 20)).toEqual([]);
    });

    it('排除已展示歌手，命中者不进入本批', () => {
        const list = [makeArtist('1'), makeArtist('2'), makeArtist('3')];
        const exclude = new Set(['test@1']);
        const batch = pickArtistBatch(list, 20, () => 0.5, exclude);
        expect(batch.map(a => a.id)).toEqual(['2', '3']);
    });

    it('候选全见过时回退全量，避免空墙', () => {
        const list = [makeArtist('1'), makeArtist('2')];
        const exclude = new Set(['test@1', 'test@2']);
        const batch = pickArtistBatch(list, 20, () => 0.5, exclude);
        expect(batch).toHaveLength(2);
    });

    it('未见过优先排前，已展示的不混入本批', () => {
        const list = [
            makeArtist('1'),
            makeArtist('2'),
            makeArtist('3'),
            makeArtist('4'),
        ];
        // 3、4 已展示；1、2 未见过
        const exclude = new Set(['test@3', 'test@4']);
        const batch = pickArtistBatch(list, 4, () => 0.5, exclude);
        expect(batch.map(a => a.id).sort()).toEqual(['1', '2']);
    });

    it('候选全见过时回退全量，避免空墙', () => {
        const list = [makeArtist('1'), makeArtist('2')];
        const exclude = new Set(['test@1', 'test@2']);
        const batch = pickArtistBatch(list, 5, () => 0.5, exclude);
        expect(batch).toHaveLength(2);
    });

    it('normalizeArtist：名字从 title/artist 兜底，头像从 artwork 兜底', () => {
        const out = normalizeArtist({
            id: 'a1',
            platform: 'netease',
            title: '林俊杰',
            artwork: 'https://img/a1.jpg',
        });
        expect(out?.name).toBe('林俊杰');
        expect(out?.avatar).toBe('https://img/a1.jpg');
        expect(out?.title).toBe('林俊杰');
        expect(out?.artist).toBe('林俊杰');
    });

    it('normalizeArtist：名字各字段全空时返回 null（无效条目丢弃）', () => {
        expect(
            normalizeArtist({ id: 'x', platform: 'kugou-lite', avatar: '' }),
        ).toBeNull();
    });
});
