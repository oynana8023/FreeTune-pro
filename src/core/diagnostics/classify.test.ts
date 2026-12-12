import { classify, ownerLabel } from './index';

describe('diagnostics classify', () => {
    it('网络超时归网络层', () => {
        const r = classify({ stage: 'getMediaSource', error: new Error('timeout of 8000ms exceeded') });
        expect(r.layer).toBe('L1');
        expect(r.owner).toBe('network');
    });

    it('风控/鉴权归源站', () => {
        const r = classify({ stage: 'getMediaSource', error: new Error('网易云风控拦截(-462)：当前网络被要求验证') });
        expect(r.layer).toBe('L2');
        expect(r.owner).toBe('source');
    });

    it('结构错误归插件', () => {
        const r = classify({ stage: 'getTopListDetail', resultBadShape: true });
        expect(r.layer).toBe('L3');
        expect(r.owner).toBe('plugin');
    });

    it('合法但空归源站无数据', () => {
        const r = classify({ stage: 'getTopListDetail', resultEmpty: true });
        expect(r.owner).toBe('source');
        expect(r.code).toBe('EMPTY_DATA');
    });

    it('归属标签可读', () => {
        expect(ownerLabel('source')).toBe('源站');
        expect(ownerLabel('app')).toBe('软件');
    });
});
