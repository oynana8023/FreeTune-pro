import {
    getDeclaredVendorPrefixes,
    setDeclaredVendorPrefixes,
    vendorFromId,
    vendorOfItem,
} from './vendor';

afterEach(() => {
    setDeclaredVendorPrefixes(null);
});

describe('vendorFromId（id 前缀 → 厂商）', () => {
    it('内置表覆盖历史写法', () => {
        expect(vendorFromId('qq_song:004D')).toBe('qq');
        expect(vendorFromId('ne_song:3319')).toBe('netease');
        expect(vendorFromId('netease:123')).toBe('netease');
        expect(vendorFromId('kugou-lite:abc')).toBe('kugou');
        expect(vendorFromId('kugou_song:abc')).toBe('kugou');
    });

    it('认不出的前缀当厂商名本身，而不是乱猜成酷狗', () => {
        expect(vendorFromId('kuwo:123')).toBe('kuwo');
        expect(vendorFromId('migu:456')).toBe('migu');
    });

    it('没有分隔符、也没有内置前缀 → undefined（不猜）', () => {
        expect(vendorFromId('004D41Y4S2')).toBeUndefined();
        expect(vendorFromId('')).toBeUndefined();
    });

    it('插件声明的 idPrefixes 优先于内置表', () => {
        setDeclaredVendorPrefixes({ xf_qq_song: 'qq', kuwo: 'kuwo' });
        expect(vendorFromId('xf_qq_song:abc')).toBe('qq');
        expect(vendorFromId('xf_qq_song')).toBe('qq');
        expect(getDeclaredVendorPrefixes().xf_qq_song).toBe('qq');
    });

    it('声明表可整表替换（卸载插件后不残留）', () => {
        setDeclaredVendorPrefixes({ a: 'qq' });
        setDeclaredVendorPrefixes({ b: 'netease' });
        expect(vendorFromId('a:1')).toBe('a');
        expect(vendorFromId('b:1')).toBe('netease');
    });
});

describe('vendorOfItem（条目 → 厂商）', () => {
    it('id 优先，其次 rawId，最后 source', () => {
        expect(vendorOfItem({ id: 'qq:1' })).toBe('qq');
        expect(vendorOfItem({ rawId: 'ne_song:2' })).toBe('netease');
        expect(vendorOfItem({ source: 'kugou' })).toBe('kugou');
        expect(vendorOfItem({ source: ['x', 'kuwo:9'] })).toBe('kuwo');
    });

    it('什么都没带时返回 undefined，不再默认酷狗', () => {
        expect(vendorOfItem({})).toBeUndefined();
        expect(vendorOfItem(null)).toBeUndefined();
    });
});
