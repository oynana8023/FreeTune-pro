import { explainFailure, scrubVendors } from '.';

describe('运行日志的「原因 / 修法」', () => {
    it('任何失败都给得出原因和下一步动作', () => {
        const codes = [
            'COPYRIGHT',
            'AUTH_REQUIRED',
            'RISK',
            'NET_TIMEOUT',
            'BAD_SHAPE',
            'EMPTY_DATA',
            'RATE_LIMIT',
            'METHOD_FAIL',
            'WHATEVER',
        ];
        for (const code of codes) {
            const out = explainFailure({
                code,
                owner: 'plugin',
                stage: 'getMediaSource',
                detail: '',
            });
            expect(out.why.length).toBeGreaterThan(4);
            expect(out.fix.length).toBeGreaterThan(4);
        }
    });

    it('风控原因要说清是签名 / 设备号 / token 哪类对不上', () => {
        const out = explainFailure({
            code: 'RISK',
            owner: 'source',
            stage: 'getMediaSource',
            detail: '酷狗回 [/v5/url] 本次请求需要验证',
        });
        expect(out.why).toContain('设备号');
    });

    it('原因和修法里不许出现平台名', () => {
        const out = explainFailure({
            code: 'AUTH_REQUIRED',
            owner: 'source',
            stage: 'getMediaSource',
            detail: '网易云有这首，但要会员或单独购买',
        });
        const text = `${out.why}${out.fix}`;
        for (const word of [
            '网易云',
            '酷狗',
            'QQ音乐',
            '酷我',
            '咪咕',
            'NetEase',
            'Kugou',
        ]) {
            expect(text).not.toContain(word);
        }
    });

    it('插件原文里的平台名会被折成「源站」，技术细节保留', () => {
        expect(
            scrubVendors(
                '网易云没搜到同一首 · 酷狗回 [/v5/url] 本次请求需要验证',
            ),
        ).toBe('源站没搜到同一首 · 源站回 [/v5/url] 本次请求需要验证');
    });
});
