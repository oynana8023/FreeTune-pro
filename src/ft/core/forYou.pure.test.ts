import {
    buildArtistPreference,
    pickForYou,
    playedKey,
    scoreForYou,
} from './forYou.pure';

import type { IPlayStatEntry } from './playStats';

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

function makeEntry(
    artist: string,
    playCount: number,
    id: string,
): IPlayStatEntry {
    return {
        key: `test@${id}`,
        platform: 'test',
        id,
        title: `Song${id}`,
        artist,
        playCount,
        listenMs: 0,
        lastPlayedAt: Date.now(),
    };
}

describe('forYou.pure', () => {
    it('歌手画像同歌手次数累加，忽略空歌手', () => {
        const pref = buildArtistPreference([
            makeEntry('周杰伦', 5, '1'),
            makeEntry('周杰伦', 3, '2'),
            makeEntry('', 4, '3'),
        ]);
        expect(pref.get('周杰伦')).toBe(8);
        expect(pref.has('')).toBe(false);
    });

    it('评分：命中画像返回权重，未命中为 0', () => {
        const pref = buildArtistPreference([makeEntry('周杰伦', 5, '1')]);
        expect(scoreForYou(makeSong('A', '周杰伦', '10'), pref)).toBe(5);
        expect(scoreForYou(makeSong('B', '陌生歌手', '11'), pref)).toBe(0);
    });

    it('听过/未听过分流，未听过作为穿插位', () => {
        const heard = makeSong('常听', '周杰伦', '1');
        const fresh = makeSong('小众', '陌生人', '2');
        const played = new Set([playedKey(heard)]);
        const pref = buildArtistPreference([makeEntry('周杰伦', 5, '1')]);

        const result = pickForYou([heard, fresh], played, pref, {
            limit: 2,
            freshMin: 1,
        });
        // 穿插位优先放未听过的小众
        expect(result[0]?.id).toBe('2');
    });

    it('习惯命中的常听曲目排在未命中常听之前', () => {
        const fav = makeSong('偏好', '周杰伦', '1');
        const other = makeSong('其他', '陈奕迅', '2');
        const played = new Set([playedKey(fav), playedKey(other)]);
        const pref = buildArtistPreference([makeEntry('周杰伦', 5, '1')]);

        const result = pickForYou([other, fav], played, pref, { limit: 2 });
        expect(result[0]?.id).toBe('1');
    });

    it('截断到上限，空候选安全返回空', () => {
        const pref = buildArtistPreference([]);
        expect(
            pickForYou([makeSong('A', '甲', '1')], new Set(), pref, {
                limit: 0,
            }),
        ).toEqual([]);
        expect(pickForYou([], new Set(), pref, { limit: 5 })).toEqual([]);
    });
});
