/**
 * 展示文本清洗：接口里的标题/歌手/简介经常夹带 HTML 实体与零宽字符。
 *
 * 典型脏数据：
 * - `AIR&amp;$HY`（本该是 `AIR&$HY`，插件没解实体，直接甩给 UI）
 * - 网易云简介里的 `&quot;`、`&#39;`、`&#x2F;`
 * - 抓取残留的零宽空格 / BOM / 连续空白，会把一行标题挤成两行
 *
 * 只做「显示层」清洗：不改业务数据（收藏、缓存、去重都用原值），
 * 所以放在 ThemeText 这一处统一兜底，而不是散落到每个页面。
 */
const NAMED_ENTITIES: Record<string, string> = {
    amp: '&',
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    nbsp: ' ',
    ensp: ' ',
    emsp: ' ',
    middot: '·',
    hellip: '…',
    mdash: '—',
    ndash: '–',
    ldquo: '“',
    rdquo: '”',
    lsquo: '‘',
    rsquo: '’',
};

/** 把实体换成字符：命名实体 + 十进制 &#123; + 十六进制 &#x1F; */
export function decodeEntities(input: string): string {
    return input.replace(
        /&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g,
        (whole, body: string) => {
            if (body[0] === '#') {
                const hex = body[1] === 'x' || body[1] === 'X';
                const code = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
                // 控制字符与非法码位原样丢弃，别把 U+0007 之类塞进 Text
                if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) {
                    return '';
                }
                if (code < 0x20 || (code >= 0x7f && code < 0xa0)) {
                    return '';
                }
                return String.fromCodePoint(code);
            }
            const named = NAMED_ENTITIES[body.toLowerCase()];
            return named ?? whole;
        },
    );
}

/** 清掉零宽、方向标记、BOM 这类「看不见但会换行错位」的码点 */
const INVISIBLE = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;

/**
 * 清洗一段展示文本：
 * 解实体 → 去不可见字符 → 折叠连续空白（含全角空格）→ 去首尾空白。
 * 非字符串（数字、undefined、React 元素）原样返回，调用方不用判类型。
 */
export function sanitizeDisplayText<T>(input: T): T {
    if (typeof input !== 'string' || input.length === 0) {
        return input;
    }
    // 没有实体也没有不可见字符时直接返回原串，避免每次渲染都做全量替换
    if (
        !/[&\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff\u3000\u00a0]/.test(
            input,
        ) &&
        !/ {2}/.test(input)
    ) {
        return input;
    }
    const decoded = decodeEntities(input).replace(INVISIBLE, '');
    return decoded
        .replace(/[\u3000\u00a0]/g, ' ')
        .replace(/[ \t]{2,}/g, ' ')
        .trim() as unknown as T;
}
