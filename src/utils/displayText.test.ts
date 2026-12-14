import { decodeEntities, sanitizeDisplayText } from './displayText';

describe('displayText', () => {
    it('解命名实体与数字实体', () => {
        expect(decodeEntities('AIR&amp;$HY')).toBe('AIR&$HY');
        expect(decodeEntities('Tom &amp; Jerry &quot;live&quot;')).toBe(
            'Tom & Jerry "live"',
        );
        expect(decodeEntities('&#39;90s&#x2F;pop&#x1F3B5;')).toBe("'90s/pop🎵");
    });

    it('不认识的实体原样保留，不吞掉数据', () => {
        expect(decodeEntities('&unknownentity; &copy;')).toBe(
            '&unknownentity; &copy;',
        );
    });

    it('控制字符与非法码位直接丢弃', () => {
        expect(decodeEntities('a&#0;b&#x1;c')).toBe('abc');
    });

    it('清掉零宽与 BOM，折叠多余空白', () => {
        expect(sanitizeDisplayText('周\u200b杰\uFEFF伦')).toBe('周杰伦');
        expect(sanitizeDisplayText('风  的  季节\u3000\u3000')).toBe('风 的 季节');
    });

    it('干净字符串原样返回（同一引用，避免无谓替换）', () => {
        const clean = '风 - 弦子';
        expect(sanitizeDisplayText(clean)).toBe(clean);
    });

    it('非字符串原样返回', () => {
        expect(sanitizeDisplayText(undefined)).toBeUndefined();
        expect(sanitizeDisplayText(12)).toBe(12);
    });
});
