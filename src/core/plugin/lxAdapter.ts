/**
 * LX（落雪）事件式自定义源桥接
 *
 * LX 源的形态与 FreeTune/MusicFree 完全不同：
 *   - 脚本不导出 module.exports，而是 `lx.on("request", handler)`
 *   - 支持哪些平台通过 `lx.send("inited", { status, sources })` 声明
 *   - 只提供 musicUrl / lyric / pic 三类动作，没有搜索、榜单
 *
 * 这里把它包成一个标准插件对象（platform = lx-<hash>），能力只有
 * getMediaSource / getLyric，App 其余入口自然不出现。
 *
 * 限制（诚实说明）：LX 的 musicUrl 需要 LX 自己的 musicInfo（hash/songmid/albumId），
 * 我们只能从曲目 id 里可靠还原**酷狗 hash**；网易云/QQ 曲目无法映射，会明确报错。
 */
import CryptoJS from 'crypto-js';

import type { PluginMethods } from './types';
import type { MusicItem, QualityKey , PluginDefinition } from '@/types';


/** LX 返回体的最小形状：取链/歌词都可能直接给字符串或包一层 data */
interface LxPayload {
    url?: string;
    lyric?: string;
    data?: { url?: string; lyric?: string };
}


const INIT_TIMEOUT_MS = 1800;

export function looksLikeLxSource(source: string): boolean {
    const head = source.slice(0, 8000);
    const hasLx = /globalThis\.lx|(?<![.\w])lx\.on\s*\(|lx\.EVENT_NAMES|lx\.send\s*\(/.test(
        head,
    );
    const hasModule = /module\.exports\s*=/.test(head);
    return hasLx && !hasModule;
}

interface LxSourceDecl {
    name?: string;
    type?: string;
    actions?: string[];
    qualitys?: string[];
}

interface LxHandlerInput {
    source?: string;
    action?: string;
    info?: MusicItem;
}

interface LxInited {
    sources?: Record<string, LxSourceDecl>;
}

interface LxRuntime {
    api: Record<string, unknown>;
    waitInited: Promise<LxInited>;
    request(source: string, action: string, info: unknown): Promise<unknown>;
}

function createRuntime(): LxRuntime {
    let requestHandler:
        | ((input: LxHandlerInput) => Promise<unknown> | unknown)
        | undefined;
    let resolveInited: (value: LxInited) => void = () => {};
    const waitInited = new Promise<LxInited>(resolve => {
        resolveInited = resolve;
        setTimeout(() => resolve({}), INIT_TIMEOUT_MS);
    });

    const api: Record<string, unknown> = {
        version: '2.0.0',
        EVENT_NAMES: {
            request: 'request',
            inited: 'inited',
            updateAlert: 'updateAlert',
        },
        on(event: string, handler: unknown) {
            if (
                event === 'request' &&
                typeof handler === 'function'
            ) {
                requestHandler = handler as (
                    input: LxHandlerInput,
                ) => Promise<unknown> | unknown;
            }
            return () => {};
        },
        send(event: string, data: unknown) {
            if (event === 'inited') {
                resolveInited((data ?? {}) as LxInited);
            }
            return Promise.resolve();
        },
        request(
            url: string,
            options?: RequestInit | ((err: unknown, res?: unknown) => void),
            callback?: (err: unknown, res?: unknown) => void,
        ) {
            const cb =
                typeof callback === 'function'
                    ? callback
                    : typeof options === 'function'
                      ? options
                      : undefined;
            fetch(url, typeof options === 'object' ? options : undefined)
                .then(async res => {
                    const text = await res.text();
                    let body: unknown = text;
                    try {
                        body = JSON.parse(text);
                    } catch {
                        // 非 JSON 原样返回
                    }
                    cb?.(null, {
                        statusCode: res.status,
                        body,
                        headers: Object.fromEntries(res.headers.entries()),
                    });
                })
                .catch((err: unknown) => cb?.(err));
            return Promise.resolve();
        },
        utils: {
            cryptoMd5: (input: string) => CryptoJS.MD5(input).toString(),
            cryptoRandomString: (len: number) =>
                Array.from({ length: len }, () =>
                    'abcdefghijklmnopqrstuvwxyz0123456789'.charAt(
                        Math.floor(Math.random() * 36),
                    ),
                ).join(''),
            bufferFrom: (input: string) => input,
            base64Encode: (input: string) => input,
            base64Decode: (input: string) => input,
        },
    };

    return {
        api,
        waitInited,
        async request(source, action, info) {
            if (!requestHandler) {
                throw new Error('LX 源未注册 request 处理器');
            }
            const result = await requestHandler({
                source,
                action,
                info: info as MusicItem,
            });
            return result;
        },
    };
}

/** 从曲目里取酷狗 hash（id 形如 `kugou-lite:<hash>`，rawId 直接就是 hash） */
function kugouHashOf(item: MusicItem): string | undefined {
    const rid = String((item as MusicItem & { rawId?: string })?.rawId ?? '');
    if (/^[0-9a-f]{32}$/i.test(rid)) {
        return rid;
    }
    const id = String(item?.id ?? '');
    const tail = id.includes(':') ? id.split(':').pop() ?? '' : id;
    return /^[0-9a-f]{32}$/i.test(tail) ? tail : undefined;
}

function vendorOf(item: MusicItem & { rawId?: string }): 'kugou' | 'netease' | 'qq' {
    const probe = `${item?.id ?? ''}|${item?.rawId ?? ''}|${item?.source ?? ''}`;
    if (/qq|QQ/.test(probe)) {
        return 'qq';
    }
    if (/ne_|netease|ne:/i.test(probe)) {
        return 'netease';
    }
    return 'kugou';
}

function urlOf(result: unknown): string | undefined {
    if (typeof result === 'string') {
        return result;
    }
    if (result && typeof result === 'object') {
        const payload = result as LxPayload;
        return payload.url ?? payload.data?.url;
    }
    return undefined;
}

function lyricOf(result: unknown): string | undefined {
    if (typeof result === 'string') {
        return result;
    }
    if (result && typeof result === 'object') {
        const payload = result as LxPayload;
        return payload.lyric ?? payload.data?.lyric;
    }
    return undefined;
}

function errorMessage(e: unknown): string {
    return e instanceof Error ? e.message : String(e);
}

export function compileLxSource(
    source: string,
     
    _env?: unknown,
): { definition: PluginDefinition; supportedMethods: string[] } {
    const runtime = createRuntime();
    // LX 脚本通过 globalThis.lx 取运行时；执行完只保留运行时引用，不给全局留残留
    const globalObject = globalThis as unknown as { lx?: unknown };
    const previous = globalObject.lx;
    globalObject.lx = runtime.api;
    try {
        // eslint-disable-next-line no-new-func
        const factory = Function(
            "'use strict';return function(){" + source + '\n}',
        )() as () => void;
        factory();
    } finally {
        if (previous === undefined) {
            delete globalObject.lx;
        } else {
            globalObject.lx = previous;
        }
    }

    const platform = `lx-${CryptoJS.MD5(source).toString().slice(0, 6)}`;

    const definition = {
        platform,
        version: '1.0.0',
        name: 'LX 取链源',
        supportedSearchType: [],
        async getMediaSource(item: MusicItem, quality?: QualityKey) {
            const vendor = vendorOf(item);
            if (vendor !== 'kugou') {
                throw new Error('LX 源仅支持酷狗曲目（缺少 hash 映射）');
            }
            const hash = kugouHashOf(item);
            if (!hash) {
                throw new Error('该曲目没有酷狗 hash，LX 源无法取链');
            }
            await runtime.waitInited;
            const type = quality === 'low' ? '128k' : '128k';
            try {
                const result = await runtime.request('kugou', 'musicUrl', {
                    type,
                    musicInfo: {
                        source: 'kugou',
                        hash,
                        songmid: hash,
                        id: hash,
                        name: item?.title,
                        singer: item?.artist,
                    },
                });
                const url = urlOf(result);
                if (!url) {
                    throw new Error('LX 源没有返回播放地址');
                }
                return { url };
            } catch (e: unknown) {
                throw new Error(`LX 取链失败：${errorMessage(e)}`);
            }
        },
        async getLyric(item: MusicItem) {
            const vendor = vendorOf(item);
            if (vendor !== 'kugou') {
                return null;
            }
            const hash = kugouHashOf(item);
            if (!hash) {
                return null;
            }
            await runtime.waitInited;
            try {
                const result = await runtime.request('kugou', 'lyric', {
                    musicInfo: {
                        source: 'kugou',
                        hash,
                        songmid: hash,
                        id: hash,
                    },
                });
                const lyric = lyricOf(result);
                return lyric ? { rawLrc: lyric, lyric } : null;
            } catch {
                return null;
            }
        },
    } as unknown as PluginDefinition;

    const supportedMethods: (keyof PluginMethods)[] = [
        'getMediaSource',
        'getLyric',
    ];
    return { definition, supportedMethods };
}
