import { filterFreeSongs, isFreeSong } from './freeSongs.pure';

function makeSong(
    overrides: Partial<IMusic.IMusicItem> = {},
): IMusic.IMusicItem {
    return {
        title: 'Song',
        artist: '甲',
        album: '',
        artwork: '',
        duration: 0,
        platform: 'test',
        id: '1',
        ...overrides,
    } as IMusic.IMusicItem;
}

describe('freeSongs.pure', () => {
    it('payType === 1 视为付费，剔除', () => {
        expect(isFreeSong(makeSong({ payType: 1 }))).toBe(false);
    });

    it('trial === true 试听片段，剔除', () => {
        expect(isFreeSong(makeSong({ trial: true }))).toBe(false);
    });

    it('loginRequired === true 需登录，剔除', () => {
        expect(isFreeSong(makeSong({ loginRequired: true }))).toBe(false);
    });

    it('字段缺省 / 未知按免费保留，不误伤', () => {
        expect(isFreeSong(makeSong())).toBe(true);
        expect(isFreeSong(makeSong({ payType: 0 }))).toBe(true);
        expect(isFreeSong(makeSong({ payType: 4 }))).toBe(true);
    });

    it('保序过滤，只留免费曲', () => {
        const list = [
            makeSong({ id: '1', payType: 1 }),
            makeSong({ id: '2', trial: true }),
            makeSong({ id: '3' }),
            makeSong({ id: '4', loginRequired: true }),
            makeSong({ id: '5' }),
        ];
        expect(filterFreeSongs(list).map(s => s.id)).toEqual(['3', '5']);
    });

    it('缺标题的条目判为不可用', () => {
        expect(isFreeSong(makeSong({ title: '' }))).toBe(false);
    });
});
