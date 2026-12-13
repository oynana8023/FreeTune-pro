import {
    __resetProbes,
    clearProbe,
    probeFailure,
    recordProbe,
} from './sourceAvailability';

describe('sourceAvailability', () => {
    beforeEach(() => __resetProbes());

    it('没试过 → null（按可用处理，不误伤）', () => {
        expect(probeFailure('qq', 'album')).toBeNull();
    });

    it('拿到数据 → 不算失败', () => {
        recordProbe('qq', 'album', { ok: true, count: 12 });
        expect(probeFailure('qq', 'album')).toBeNull();
    });

    it('空列表 / 报错 → 算失败', () => {
        recordProbe('qq', 'album', { ok: true, count: 0 });
        expect(probeFailure('qq', 'album')).not.toBeNull();
        recordProbe('netease', 'album', { ok: false });
        expect(probeFailure('netease', 'album')).not.toBeNull();
    });

    it('不同源、不同能力互不影响', () => {
        recordProbe('qq', 'album', { ok: false });
        expect(probeFailure('netease', 'album')).toBeNull();
        expect(probeFailure('qq', 'rank')).toBeNull();
    });

    it('清掉结论后回到未知', () => {
        recordProbe('qq', 'album', { ok: false });
        clearProbe('qq', 'album');
        expect(probeFailure('qq', 'album')).toBeNull();
    });
});
