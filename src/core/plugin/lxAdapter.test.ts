import { compileLxSource, looksLikeLxSource } from './lxAdapter';

const LxSource = `
globalThis.lx.on('request', ({ source, action, info }) => {
  if (action === 'musicUrl') {
    return Promise.resolve({ url: 'https://example.com/' + info.musicInfo.hash + '.mp3' });
  }
  if (action === 'lyric') {
    return Promise.resolve({ lyric: '[00:00]hello' });
  }
  return null;
});
globalThis.lx.send('inited', { status: true, sources: { kugou: { name: '测试源', actions: ['musicUrl'], qualitys: ['128k'] } } });
`;

describe('LX 桥接', () => {
    it('能识别 LX 源、不会误判普通插件', () => {
        expect(looksLikeLxSource(LxSource)).toBe(true);
        expect(
            looksLikeLxSource('module.exports = { platform: "x", search() {} }'),
        ).toBe(false);
    });

    it('编成插件后 platform 稳定，能力只有取链/歌词', () => {
        const a = compileLxSource(LxSource);
        const b = compileLxSource(LxSource);
        expect(a.definition.platform).toMatch(/^lx-[0-9a-f]{6}$/);
        expect(a.definition.platform).toBe(b.definition.platform);
        expect(a.supportedMethods).toEqual(['getMediaSource', 'getLyric']);
    });

    it('酷狗 hash 可取链，其它平台明确报错', async () => {
        const { definition } = compileLxSource(LxSource);
        const anyDef = definition as any;
        const kg = { id: 'kugou-lite:abcdefabcdefabcdefabcdefabcdef12' };
        const res = await anyDef.getMediaSource(kg, 'standard');
        expect(res.url).toContain('abcdefabcdefabcdefabcdefabcdef12');
        await expect(
            anyDef.getMediaSource({ id: 'ne:123' }, 'standard'),
        ).rejects.toThrow(/仅支持酷狗/);
        await expect(
            anyDef.getMediaSource({ id: 'kugou-lite:notahash' }, 'standard'),
        ).rejects.toThrow(/hash/);
    });
});
