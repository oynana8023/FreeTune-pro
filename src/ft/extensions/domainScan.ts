/**
 * 插件域名静态扫描（R8.1 第一层）
 *
 * 【为什么是静态扫描而不是代理白名单】安卓端给插件套 HTTP 代理需要额外原生模块，
 * 而且一旦误判就把正常取链也拦死，插件作者一改域名就全线报错。先用「装前告诉用户
 * 这个插件会连哪些站」这种零风险做法：看得见，就不需要猜。
 *
 * 【只认带协议的完整地址】插件里可能出现 `http://host`、`https://host`。
 * 裸域名（如 `foo.kugou.com/v5/url`）也会扫出来并标记为非 HTTPS，因为拼 URL 常量时
 * 常写成 `const GATEWAY = 'https://gateway.kugou.com'` + 路径，协议在常量里，能匹配。
 */

export interface IDomainHit {
    host: string;
    secure: boolean;
    count: number;
}

/** 本机地址不具外发意义，扫出来只会干扰判断 */
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'];

const URL_RE = /(https?):\/\/([A-Za-z0-9.-]+)/gi;

/**
 * 去掉注释再扫。插件里注释常写文档地址（比如「返回的图是 http://imge.kugou.com/…」），
 * 那是说明不是请求，混进清单只会让用户误判。字符串保留——URL 常量都在字符串里。
 */
function stripComments(code: string): string {
    return code
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

export function scanDomains(code: string): IDomainHit[] {
    const hits = new Map<string, IDomainHit>();
    if (!code) return [];

    for (const match of stripComments(code).matchAll(URL_RE)) {
        const secure = (match[1] ?? '').toLowerCase() === 'https';
        const host = (match[2] ?? '').toLowerCase();
        if (!host || LOCAL_HOSTS.includes(host)) continue;
        // 纯数字/纯点号不是域名（正则已要求字母数字，这里再挡一次意外）
        if (!/[a-z]/i.test(host)) continue;

        const prev = hits.get(host);
        if (prev) {
            prev.count += 1;
            // 同一域名出现 http 与 https 两种写法时，按不安全的那个报
            prev.secure = prev.secure && secure;
        } else {
            hits.set(host, { host, secure, count: 1 });
        }
    }

    return Array.from(hits.values()).sort((a, b) => {
        if (a.secure !== b.secure) return a.secure ? 1 : -1;
        return b.count - a.count;
    });
}

/** 给用户看的清单：不安全的一行一个「⚠」，安全的直接列 */
export function formatDomainList(hits: IDomainHit[], limit = 20): string {
    const shown = hits.slice(0, limit);
    const lines = shown.map(hit => (hit.secure ? hit.host : `⚠ ${hit.host}（非 HTTPS）`));
    if (hits.length > limit) {
        lines.push(`…共 ${hits.length} 个域名`);
    }
    const insecure = hits.filter(hit => !hit.secure).length;
    return lines.join('\n') + (insecure ? `\n\n其中 ${insecure} 个域名不是 HTTPS，数据是明文传输的。` : '');
}
