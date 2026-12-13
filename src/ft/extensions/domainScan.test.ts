import { formatDomainList, scanDomains } from './domainScan';

describe('scanDomains', () => {
    it('去重并按次数排序，http 与 https 混用时按不安全报', () => {
        const hits = scanDomains(`
            const A = 'https://gateway.kugou.com';
            const B = 'https://gateway.kugou.com/v5/url';
            const C = 'http://imge.kugou.com/logo.png';
        `);
        expect(hits).toHaveLength(2);
        // 不安全的排前面，用户第一眼看到的是风险项
        expect(hits[0]!.host).toBe('imge.kugou.com');
        expect(hits[0]!.secure).toBe(false);
        expect(hits[1]!.host).toBe('gateway.kugou.com');
        expect(hits[1]!.count).toBe(2);
        expect(hits[1]!.secure).toBe(true);
    });

    it('注释里的域名不算请求', () => {
        const code = [
            '// 封面模板是 http://imge.kugou.com/stdmusic/{size}/x.jpg',
            '/* 文档：https://docs.example.com */',
            "const A = 'https://api.real.com';",
        ].join('\n');
        const hits = scanDomains(code);
        expect(hits.map(h => h.host)).toEqual(['api.real.com']);
    });

    it('跳过本机地址，空源码无结果', () => {
        expect(scanDomains("fetch('http://localhost:3000/x')")).toHaveLength(0);
        expect(scanDomains('')).toHaveLength(0);
    });

    it('清单里给非 HTTPS 打标', () => {
        const hits = scanDomains("a('https://ok.com'); b('http://plain.com');");
        const text = formatDomainList(hits);
        expect(text).toContain('⚠ plain.com');
        expect(text).not.toContain('⚠ ok.com');
        expect(text).toContain('不是 HTTPS');
    });
});
