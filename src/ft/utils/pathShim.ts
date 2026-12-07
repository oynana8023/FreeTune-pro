/**
 * path-browserify 的最小替代：只实现本项目用到的 POSIX 路径操作。
 * 引入它的原是纯 JS 库，这里用 40 行取代一个依赖，行为一致（Android/iOS 路径都是 POSIX）。
 */
const SEP = '/';

export function dirname(p: string): string {
    if (!p) return '.';
    const trimmed = p.replace(/\/+$/, '');
    const i = trimmed.lastIndexOf(SEP);
    if (i < 0) return '.';
    if (i === 0) return SEP;
    return trimmed.slice(0, i);
}

export function basename(p: string, ext?: string): string {
    if (!p) return '';
    const trimmed = p.replace(/\/+$/, '');
    const i = trimmed.lastIndexOf(SEP);
    let base = i < 0 ? trimmed : trimmed.slice(i + 1);
    if (ext && base.endsWith(ext)) base = base.slice(0, -ext.length);
    return base;
}

export function extname(p: string): string {
    const base = basename(p);
    const i = base.lastIndexOf('.');
    return i <= 0 ? '' : base.slice(i);
}

export function join(...parts: string[]): string {
    return parts
        .filter(Boolean)
        .map((s, i) => (i === 0 ? s.replace(/\/+$/, '') : s.replace(/^\/+|\/+$/g, '')))
        .join(SEP);
}

export default { dirname, basename, extname, join };
