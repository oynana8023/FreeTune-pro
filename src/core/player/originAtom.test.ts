/**
 * 换源后「实际出声那条」的身份映射：取词 / 取评论全靠它，
 * 错一位就会拿到别人版本的歌词，所以单独钉住。
 */
import { effectiveSourceItem, setSourceOrigin } from './originAtom';

import type { MusicItem } from '@/types';

const qqItem = {
    id: 'qq_song:004D25HJ1jtFay',
    platform: 'qq',
    title: 'Ode to Joy',
    artist: '郎朗',
    album: 'The Holiday Season',
    artwork: 'https://example.com/qq.jpg',
    duration: 200000,
} as unknown as MusicItem;

describe('effectiveSourceItem', () => {
    afterEach(() => {
        setSourceOrigin(null);
    });

    it('没有换源时原样返回', () => {
        expect(effectiveSourceItem(qqItem)).toBe(qqItem);
    });

    it('换源到网易云时把 id 换成 netease:<id>，并把 rawId/neId 一起给插件', () => {
        setSourceOrigin({
            origin: 'netease',
            swapped: true,
            itemId: '3460493895',
            exact: true,
        });
        const out = effectiveSourceItem(qqItem);
        expect(out.id).toBe('netease:3460493895');
        expect((out as unknown as { rawId: string }).rawId).toBe('3460493895');
        expect((out as unknown as { neId: string }).neId).toBe('3460493895');
        // 其余元数据不能丢：UI 仍按原标题/歌手展示
        expect(out.title).toBe(qqItem.title);
        expect(out.platform).toBe('qq');
    });

    it('换源到酷狗时换成 kugou hash', () => {
        setSourceOrigin({
            origin: 'kugou',
            swapped: true,
            itemId: 'B3A52A7A958BF0AED0EBFBA2E9A818B7',
            exact: true,
        });
        const out = effectiveSourceItem(qqItem);
        expect(out.id).toBe('kugou-lite:B3A52A7A958BF0AED0EBFBA2E9A818B7');
        expect((out as unknown as { khash: string }).khash).toBe(
            'B3A52A7A958BF0AED0EBFBA2E9A818B7',
        );
    });

    it('相似歌兜底（exact=false）不换身份：那是猜的，词会串版本', () => {
        setSourceOrigin({
            origin: 'netease',
            swapped: true,
            itemId: '999',
            exact: false,
        });
        expect(effectiveSourceItem(qqItem)).toBe(qqItem);
    });
});
