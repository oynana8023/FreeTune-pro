// 原生模块只用来取 StreamType 常量，单测环境没有 TurboModule，直接给出纯值
jest.mock('@/native/audioEngine', () => ({
    StreamType: { Progressive: 'progressive' },
}));

// 原生定时器在单测环境不存在：这里用真实 Promise + 立即返回的 delay 代替，只验证业务收敛逻辑
jest.mock('@/infra/timer', () => ({
    withTimeout: async (promise: Promise<unknown>) => promise,
    delay: async () => undefined,
    TimeoutError: class TimeoutError extends Error {},
}));

import { isBuiltinHandledPlatform, resolveBuiltinSource } from './builtin';

import type { MusicItem } from '@/types';

const target: MusicItem = {
    platform: 'qq',
    id: 'qq:003mtpTf0Yj6Bi',
    title: '幻想',
    artist: '黄霄雲、赖美云',
} as MusicItem;

function jsonResponse(body: unknown, ok = true) {
    return {
        ok,
        json: async () => body,
    } as unknown as Response;
}

describe('内置音源 · 平台接管范围', () => {
    it('QQ 由内置音源接管，其它平台不抢', () => {
        expect(isBuiltinHandledPlatform('qq')).toBe(true);
        expect(isBuiltinHandledPlatform('netease')).toBe(false);
        expect(isBuiltinHandledPlatform('本地')).toBe(false);
    });
});

describe('内置音源 · 严格同歌手匹配', () => {
    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('搜到同歌手同名曲就取链，并标注换源与来源平台', async () => {
        const fetchMock = jest
            .fn()
            .mockResolvedValueOnce(
                jsonResponse([
                    {
                        id: 'other',
                        name: '幻想',
                        artist: ['别的歌手'],
                    },
                    {
                        id: '1876001',
                        name: '幻想',
                        artist: ['黄霄雲', '赖美云'],
                        album: '幻想',
                    },
                ]),
            )
            .mockResolvedValueOnce(
                jsonResponse({ url: 'https://m801.music.126.net/x.flac', br: 1624 }),
            );
        global.fetch = fetchMock as unknown as typeof fetch;

        const result = await resolveBuiltinSource(target, 'standard');

        expect(result).not.toBeNull();
        expect(result?.source.url).toBe('https://m801.music.126.net/x.flac');
        expect(result?.originSource).toBe('netease');
        expect(result?.swapped).toBe(true);
        // 第二次请求带的是严格匹配到的候选 id，不是列表第一条
        expect(String(fetchMock.mock.calls[1][0])).toContain('id=1876001');
    });

    it('只有同名不同歌手：判定无源，不拿别人的版本顶替', async () => {
        global.fetch = jest
            .fn()
            .mockResolvedValueOnce(
                jsonResponse([{ id: 'x', name: '幻想', artist: ['别的歌手'] }]),
            ) as unknown as typeof fetch;

        const result = await resolveBuiltinSource(target, 'standard');

        expect(result).toBeNull();
    });

    it('取链首次 503、重试后成功：仍能拿到源', async () => {
        const fetchMock = jest
            .fn()
            .mockResolvedValueOnce(
                jsonResponse([
                    { id: '1876001', name: '幻想', artist: ['黄霄雲', '赖美云'] },
                ]),
            )
            .mockResolvedValueOnce(jsonResponse({}, false))
            .mockResolvedValueOnce(
                jsonResponse({ url: 'https://m801.music.126.net/x.flac' }),
            );
        global.fetch = fetchMock as unknown as typeof fetch;

        const result = await resolveBuiltinSource(target, 'standard');

        expect(result?.source.url).toBe('https://m801.music.126.net/x.flac');
    });

    it('网关卡死（请求抛错）：收敛成无源，不把异常抛给播放链', async () => {
        global.fetch = jest
            .fn()
            .mockRejectedValue(
                new Error('timeout'),
            ) as unknown as typeof fetch;

        await expect(resolveBuiltinSource(target, 'standard')).resolves.toBeNull();
    });
});
