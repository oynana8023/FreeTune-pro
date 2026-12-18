import {
    dedupeSongs,
    pickFeatured,
    shuffleSongs,
    songKey,
} from './featuredSongs.pure';

function makeSong(
    title: string,
    artist: string,
    id: string,
): IMusic.IMusicItem {
    return {
        title,
        artist,
        album: '',
        artwork: '',
        duration: 0,
        platform: 'test',
        id,
    } as IMusic.IMusicItem;
}

describe('featuredSongs', () => {
    it('去重键归一空格/大小写/标点', () => {
        const a = makeSong(' 两个我 ', '向 野', '1');
        const b = makeSong('两个我', '向野', '2');
        expect(songKey(a)).toBe(songKey(b));
    });

    it('保序去重：保留第一次出现位置，重复条目剔除', () => {
        const list = [
            makeSong('A', '甲', '1'),
            makeSong('B', '乙', '2'),
            makeSong('a', '甲', '3'),
            makeSong('C', '丙', '4'),
        ];
        const kept = dedupeSongs(list);
        expect(kept.map(s => s.id)).toEqual(['1', '2', '4']);
    });

    it('洗牌不丢元素、不增元素', () => {
        const list = [makeSong('A', '甲', '1'), makeSong('B', '乙', '2')];
        const shuffled = shuffleSongs(list, () => 0.5);
        expect(shuffled).toHaveLength(2);
        expect(shuffled.map(s => s.id).sort()).toEqual(['1', '2']);
    });

    it('精选挑选截断到上限', () => {
        const list = Array.from({ length: 40 }, (_, i) =>
            makeSong(`Song${i}`, `Artist${i}`, `${i}`),
        );
        expect(pickFeatured(list, 30)).toHaveLength(30);
    });

    it('空列表安全返回空', () => {
        expect(pickFeatured([])).toEqual([]);
    });
});
