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

import type { PluginDefinition } from '@/types';

import type { PluginMethods } from './types';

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
    info?: any;
}

interface LxRuntime {
    api: Record<string, unknown>;
    waitInited: Promise<{ sources?: Record<string, LxSourceDecl> }>;
    request(
        source: string,
        action: string,
        info: any,
    ): Promise<any>;
}

function createRuntime(): LxRuntime {
    let requestHandler:
        | ((input: LxHandlerInput) => Promise<any> | any)
        | undefined;
    let resolveInited: (value: any) => void = () => {};
    const waitInited = new Promise<any>(resolve => {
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
        on(event: string, handler: any) {
            if (event === 'request' && typeof handler === 'function') {
                requestHandler = handler;
            }
            return () => {};
        },
        send(event: string, data: any) {
            if (event === 'inited') {
                resolveInited(data ?? {});
            }
            return Promise.resolve();
        },
        request(url: string, options: any, callback: any) {
            const cb =
                typeof callback === 'function'
                    ? callback
                    : typeof options === 'function'
                      ? options
                      : undefined;
            fetch(url, typeof options === 'object' ? options : undefined)
                .then(async res => {
                    const text = await res.text();
                    let body: any = text;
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
            const result = await requestHandler({ source, action, info });
            return result;
        },
    };
}

/** 从曲目里取酷狗 hash（id 形如 `kugou-lite:<hash>`，rawId 直接就是 hash） */
function kugouHashOf(item: any): string | undefined {
    const rid = String(item?.rawId ?? '');
    if (/^[0-9a-f]{32}$/i.test(rid)) {
        return rid;
    }
    const id = String(item?.id ?? '');
    const tail = id.includes(':') ? id.split(':').pop() ?? '' : id;
    return /^[0-9a-f]{32}$/i.test(tail) ? tail : undefined;
}

function vendorOf(item: any): 'kugou' | 'netease' | 'qq' {
    const probe = `${item?.id ?? ''}|${item?.rawId ?? ''}|${item?.source ?? ''}`;
    if (/qq|QQ/.test(probe)) {
        return 'qq';
    }
    if (/ne_|netease|ne:/i.test(probe)) {
        return 'netease';
    }
    return 'kugou';
}

function urlOf(result: any): string | undefined {
    if (typeof result === 'string') {
        return result;
    }
    if (result && typeof result === 'object') {
        return result.url ?? result.data?.url;
    }
    return undefined;
}

export function compileLxSource(
    source: string,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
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
        async getMediaSource(item: any, quality?: string) {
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
            } catch (e: any) {
                throw new Error(`LX 取链失败：${e?.message ?? e}`);
            }
        },
        async getLyric(item: any) {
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
                const lyric =
                    typeof result === 'string'
                        ? result
                        : result?.lyric ?? result?.data?.lyric;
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
