import { dedupeMvs, pickMvBatch } from './mvWall.pure';

function makeMv(id: string, overrides: Partial<IMv.IMvItem> = {}): IMv.IMvItem {
    return {
        id,
        rawId: id,
        source: 'test',
        title: `Mv${id}`,
        artist: '甲',
        artwork: '',
        ...overrides,
    } as IMv.IMvItem;
}

describe('mvWall.pure', () => {
    it('保序去重 MV（按来源 @ id/rawId）', () => {
        const list = [makeMv('1'), makeMv('2'), makeMv('1'), makeMv('3')];
        expect(dedupeMvs(list).map(m => m.id)).toEqual(['1', '2', '3']);
    });

    it('跨源同 id 不误判为重复', () => {
        const list = [
            makeMv('1', { source: 'netease' }),
            makeMv('1', { source: 'qq' }),
        ];
        expect(dedupeMvs(list)).toHaveLength(2);
    });

    it('分批截断到上限，不增不丢', () => {
        const list = Array.from({ length: 25 }, (_, i) => makeMv(`${i}`));
        const batch = pickMvBatch(list, 20, () => 0.5);
        expect(batch).toHaveLength(20);
        expect(batch.map(m => m.id).sort()).toHaveLength(20);
    });

    it('空 MV / 缺键条目剔除', () => {
        expect(dedupeMvs([makeMv('')])).toEqual([]);
        expect(pickMvBatch([], 20)).toEqual([]);
    });

    it('排除已展示 MV，命中者不进入本批', () => {
        const list = [makeMv('1'), makeMv('2'), makeMv('3')];
        const exclude = new Set(['test@1']);
        const batch = pickMvBatch(list, 20, () => 0.5, exclude);
        expect(batch.map(m => m.id)).toEqual(['2', '3']);
    });

    it('候选全见过时回退全量，避免空墙', () => {
        const list = [makeMv('1'), makeMv('2')];
        const exclude = new Set(['test@1', 'test@2']);
        const batch = pickMvBatch(list, 20, () => 0.5, exclude);
        expect(batch).toHaveLength(2);
    });
});
