import { exists } from '@dr.pogodin/react-native-fs';
import CryptoJS from 'crypto-js';
import { URL as WhatwgURL } from 'react-native-url-polyfill';

import { vendorOfItem } from '@/core/player/vendor';
import { supportsDash } from '@/infra/device';
import { getNetworkClass, onNetworkClassChange } from '@/infra/network';
import { delay, TimeoutError, withTimeout } from '@/infra/timer';
import { StreamType, type AudioSource } from '@/native/audioEngine';
import {
    localAnchorToUri,
    isLocalPlatform,
    mediaKey,
    pickSameSongStrict,
    pickSimilarMusic,
    QUALITY_KEYS,
    similarSearchTitle,
} from '@/utils/media';

import {
    SourceCache,
    sourceCacheKey,
    type ResolvedSource,
} from './sourceCache';

import type { IConfig } from '@/core/config';
import type { IMediaMeta } from '@/core/mediaMeta';
import type { IPluginManager, Plugin } from '@/core/plugin';
import type { NetworkClass } from '@/infra/network';
import type {
    MediaSource,
    MusicItem,
    QualityKey,
    SessionLogPort,
    DiagnosticsPort,
} from '@/types';

/** 同插件内换源时最多看几条搜索结果（要跨 qq/kugou/kuwo/netease 各取一条） */
const SAME_PLATFORM_CANDIDATES = 8;

/** 版本后缀（Live / 现场 / 伴奏 / 重制 / DJ 版…）：搜不到原版时退一步按去掉后缀的歌名搜 */
const VERSION_SUFFIX_RE =
    /[（(【]\s*(live|现场|演唱会|伴奏|纯音乐|remaster(?:ed)?|dj|remix|acoustic|翻自|cover)[^)）】]*[)）】]/gi;

/** 去掉版本后缀后的歌名；去完为空则原样返回 */
function stripVersionSuffix(title: string): string {
    const stripped = title
        .replace(VERSION_SUFFIX_RE, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return stripped || title;
}

/**
 * 曲目所属的上游音源名（厂商名，如 qq / netease / kugou / 第三方自报的 kuwo）
 *
 * 以前这里自带一张写死的别名表，只认内置三家的几种写法：
 * 第三方插件造 `kuwo:` 或 `xf_qq_song:` 这类前缀就落不进任何分支，快路径、熔断、换源全失效。
 * 现在统一交给 core 的厂商判定（插件可声明 idPrefixes，内置表兜底）。
 */
function upstreamSourceOf(item: MusicItem): string {
    if (typeof item.qqSongId === 'string' && item.qqSongId) {
        return 'qq';
    }
    const vendor = vendorOfItem(item as any);
    if (vendor) {
        return vendor;
    }
    const id = typeof item.id === 'string' ? item.id : '';
    const idx = id.indexOf(':');
    return idx > 0 ? id.slice(0, idx).toLowerCase() : '';
}

/** 相似歌搜索时每个插件取前几条候选 */
const SIMILAR_CANDIDATES = 2;

/** 单次跨插件搜索的超时（毫秒） */
const SEARCH_TIMEOUT_MS = 5000;

/** 单次 getMediaSource 超时（毫秒） */
const GETMEDIASOURCE_TIMEOUT_MS = 6000;

/** 一整次解析的总预算（毫秒），须显著小于原生 25s（防插件挂死占住 in-flight） */
const RESOLVE_BUDGET_MS = 15000;

/**
 * 各级「换源」环节的硬上限
 *
 * 实测基线（0.0.22 真机）：切歌到出声 p50 7.8s、p95 38s。38s 不是解码慢，是
 * direct（4 档音质）→ sameVendorSwap（搜索+取链）→ preferredCross（再搜索+取链）
 * 串行叠出来的。一级卡住不该连累后面所有级，所以每级各自封顶，
 * 超了就记一条 timeout 级失败、交给下一级——用户等的是「有没有别的地方能出声音」。
 */
const LEVEL_TOTAL_CAP_MS = 7000;
/**
 * 原平台（direct）这一级自己的预算，比整级上限短一半。
 *
 * 真机日志：一首没登录就取不到的酷狗歌（周杰伦《枫》），四档音质各打 1.2~2.6s，
 * 把 7s 级预算吃满后直接判 unavailable —— **跨源兜底一级都没跑**。
 * 明明网易云能放，却因为「同一家换个音质再试试」把预算烧光。
 * 所以 direct 只给 3.5s：拿不到就让位给 sameVendorSwap / preferredCross。
 */
const DIRECT_LEVEL_CAP_MS = 3500;

/**
 * 「这家要登录」这事记多久（毫秒）。
 * 太短则并发来不及复用（下一首又要先等一次 AUTH_REQUIRED），
 * 太长则用户刚登录完还在被绕开。90 秒够覆盖连续切歌，也不至于误伤一整场。
 */
const AUTH_BLOCK_MEMORY_MS = 90 * 1000;

/** 本地文件存在性探测的上限（毫秒）：本地盘应瞬回，超过就当不可用、别拖垮整次解析 */
const LOCAL_PROBE_TIMEOUT_MS = 1500;

/** 跨源「这个插件的这家不行」记多久（毫秒）：同厂商多包时避免重复搜同一首 */
const CROSS_FAIL_MEMORY_MS = 90 * 1000;

/** 网络归类补查的上限（毫秒）：桥挂死不能把整次解析拖到原生兜底才失败 */
const NETWORK_PROBE_TIMEOUT_MS = 1500;

/** getMediaSource 出错后重试前的延时（毫秒，对齐 legacy） */
const RETRY_DELAY_MS = 150;

/** 坏源链冷却时长：原生判失败的 url，TTL 内重解析不再交回退链（对齐跨源冷却 90s） */
const BAD_SOURCE_TTL_MS = 90 * 1000;

/** 一个候选解析结果：可播音源 + 用于定缓存 TTL 的 maxAge + 是否来自相似歌兜底 */
type Candidate = {
    resolved: ResolvedSource;
    maxAge?: number;
    similar?: boolean;
};

/**
 * 一次 getMediaSource 调用的结果：拿到源 / 这一档没有源（插件正常返回空）/ 插件抛错 / 超时或预算耗尽
 * 抛错与超时要分开：插件对某一档抛错很常见（非会员拿 high / super 多半是 403），换一档往往能播，该继续回退；
 * 超时则说明插件后端卡住了，别的档走的是同一个后端，再试只会把剩下的预算也耗光
 */
type GetMediaSourceResult =
    | { kind: 'source'; source: MediaSource }
    | { kind: 'none' }
    /** authRequired：这一家要登录才给链（换音质无意义，上层应立刻换源） */
    | { kind: 'error'; authRequired?: boolean }
    | { kind: 'timeout' };

/**
 * 生成音质回退顺序：从目标音质开始，按方向（asc=优先更高、desc=优先更低）依次尝试
 * 例：目标 standard、asc → [standard, high, super, low]
 */
function getQualityFallbackOrder(
    target: QualityKey,
    direction: 'asc' | 'desc',
): QualityKey[] {
    const t = QUALITY_KEYS.indexOf(target);
    if (t < 0) {
        return [...QUALITY_KEYS];
    }
    const higher = QUALITY_KEYS.slice(t + 1); // 比目标高，升序
    const lower = QUALITY_KEYS.slice(0, t).reverse(); // 比目标低，降序（就近优先）
    return direction === 'asc'
        ? [target, ...higher, ...lower]
        : [target, ...lower, ...higher];
}

/**
 * 按 URL 后缀判流类型：.m3u8→hls、.mpd→dash、其余→progressive
 * 先手动剥掉 query/fragment 再看后缀，不依赖 RN 简化的 URL 实现（它对大写 scheme / 协议相对 URL 会漏判）
 */
function detectStreamType(url: string): StreamType {
    const clean = (url.split('#')[0]?.split('?')[0] ?? '').toLowerCase();
    if (clean.endsWith('.m3u8')) {
        return StreamType.Hls;
    }
    if (clean.endsWith('.mpd')) {
        return StreamType.Dash;
    }
    return StreamType.Progressive;
}

/**
 * 当前平台引擎是否不支持该候选流：DASH 在不支持平台（iOS 引擎暂不支持）上跳过该候选，
 * 交回退链找 hls / progressive，避免开播即 E_UNSUPPORTED 后再陷类型纠正循环
 */
function isUnsupportedStream(url: string): boolean {
    return !supportsDash && detectStreamType(url) === StreamType.Dash;
}

/** 旧插件的 cacheControl → maxAge 映射：cache=永久(-1)、no-store=不缓存(0)、其余(含 no-cache)=默认 */
function mapLegacyCacheControlToMaxAge(
    cacheControl: 'cache' | 'no-cache' | 'no-store' | undefined,
): number | undefined {
    switch (cacheControl) {
        case 'cache':
            return -1;
        case 'no-store':
            return 0;
        default:
            return undefined;
    }
}

/** 某 header 是否已存在（大小写不敏感） */
function hasHeaderCI(headers: Record<string, string>, name: string): boolean {
    const lower = name.toLowerCase();
    return Object.keys(headers).some(k => k.toLowerCase() === lower);
}

/**
 * 本地文件这次在不在（只查存在性，不保证能打开读）
 * 只服务本次播放决策，**不写任何持久化**：SD 卡未挂载、权限被撤、云盘占位文件都会探测失败，
 * 但文件其实还在——据此清掉用户的下载记录风险远大于收益。真正的收敛交给扫描与用户显式操作
 * 也不缓存结果：用户可能刚在文件管理器里把它删了
 */
async function fileExists(path: string, budgetMs: number): Promise<boolean> {
    try {
        // 限时：失效的网络挂载点 / 云盘占位路径可能卡住，不能让它吃掉整次解析预算
        return await withTimeout(
            exists(path),
            Math.min(LOCAL_PROBE_TIMEOUT_MS, Math.max(budgetMs, 0)),
        );
    } catch {
        return false; // 探测失败 / 超时（权限、存储卸载）同样按不可用处理，落回联网
    }
}

/** 从 http(s)://user:pass@host 抽出 basic auth，返回去掉凭证的 url + Authorization 值（无凭证则原样） */
function formatAuthUrl(url: string): { url: string; auth?: string } {
    try {
        const parsed = new WhatwgURL(url);
        if (parsed.username && parsed.password) {
            const cred = `${decodeURIComponent(
                parsed.username,
            )}:${decodeURIComponent(parsed.password)}`;
            const auth = `Basic ${CryptoJS.enc.Base64.stringify(
                CryptoJS.enc.Utf8.parse(cred),
            )}`;
            parsed.username = '';
            parsed.password = '';
            return { url: parsed.toString(), auth };
        }
    } catch {
        // 解析失败，原样返回
    }
    return { url };
}

/** 把插件返回的 MediaSource 收成引擎要的 AudioSource；无有效 url（含纯空白）返 null；userAgent / URL 内 basic auth 并进 headers */
function buildAudioSource(ms: MediaSource): AudioSource | null {
    const raw = typeof ms.url === 'string' ? ms.url.trim() : '';
    if (raw.length === 0) {
        return null;
    }
    const { url, auth } = formatAuthUrl(raw);
    const headers: Record<string, string> = { ...(ms.headers ?? {}) };
    if (ms.userAgent && !hasHeaderCI(headers, 'user-agent')) {
        headers['User-Agent'] = ms.userAgent;
    }
    if (auth && !hasHeaderCI(headers, 'authorization')) {
        headers.Authorization = auth;
    }
    return {
        url,
        headers: Object.keys(headers).length > 0 ? headers : undefined,
    };
}

export interface SourceResolverDeps {
    pluginManager: IPluginManager;
    mediaMeta: IMediaMeta;
    config: IConfig;
    cache: SourceCache;
    sessionLog: SessionLogPort;
    diagnostics: DiagnosticsPort;
}

export interface ResolveOptions {
    /**
     * 允许相似歌兑底：跨插件模糊搜索换一首能播的（仅播放开启；下载不换歌，模糊匹配可能拿到不同的歌）
     * 注意：替代源是「同一首换解析器」、不换歌，不受此开关限制
     */
    allowSimilarFallback?: boolean;
    /**
     * 上一次播到的是试听段（30s 左右）：这次先走「主备播放源」严格匹配，
     * 拿到完整源就换，拿不到再退回原本的试听源。
     */
    forcePreferredSource?: boolean;
    /**
     * 本次播放优先使用的本地文件（裸路径）；仅属于当前 slot，不进入 MusicItem / 队列 / 会话
     * 文件不可用时照常回退 mediaMeta 锚点与联网解析
     */
    preferredLocalPath?: string;
}

/**
 * 解析没拿到音源的原因
 * - `unavailable` 插件 / 内嵌 / 相似歌兜底都给不出可播地址
 * - `cellularBlocked` 流量闸拦下：不是这首歌有问题，换一首同样过不去
 */
export type SourceFailureReason = 'unavailable' | 'cellularBlocked';

/** 音源解析结果：拿到源，或没拿到并给出原因 */
export type SourceOutcome =
    | { ok: true; source: ResolvedSource }
    | { ok: false; reason: SourceFailureReason };

/**
 * 音源解析：把一首 MusicItem 解析成可播音源
 * 顺序：本地文件 → 流量闸 → 替代源或本插件按音质回退 → MusicItem 自带内嵌/直链 → 相似歌兜底
 * 结果走 SourceCache（TTL 缓存 + in-flight 去重 + streamType 记忆）
 */
export class SourceResolver {
    readonly #plugins: IPluginManager;
    readonly #mediaMeta: IMediaMeta;
    readonly #config: IConfig;
    readonly #cache: SourceCache;
    readonly #sessionLog: SessionLogPort;
    readonly #diagnostics: DiagnosticsPort;
    /** 当前网络归类；订阅首报到达前是 unknown，届时按需现查一次 */
    #network: NetworkClass = 'unknown';

    constructor(deps: SourceResolverDeps) {
        this.#plugins = deps.pluginManager;
        this.#mediaMeta = deps.mediaMeta;
        this.#config = deps.config;
        this.#cache = deps.cache;
        this.#sessionLog = deps.sessionLog;
        this.#diagnostics = deps.diagnostics;
        // 单例常驻，退订函数不保留
        onNetworkClassChange(next => {
            this.#network = next;
        });
    }

    /**
     * 同一首歌同一档音质的并发请求合并成一个。
     *
     * 真机日志里同一时刻出现两条 `插件取链 成 1197ms`：当前槽与预热槽各发了一次完全相同的请求，
     * 白花一次联网 + 把 p50 拉高一倍，两边的结果还各记一条 span。按 key 挂在同一个 promise 上即可。
     * key 带上 allowSimilarFallback 与 preferredLocalPath——这两项不同结论可能不同，不能共用。
     */
    #inflight = new Map<string, Promise<SourceOutcome>>();
    /**
     * 插件平台 → 最近一次「要登录才给链」的时间戳（毫秒）。
     * 未登录时酷狗每一首都会在 1.3s 左右回 AUTH_REQUIRED，
     * 记下来就能让跨源搜索与它并发跑，而不是等它失败完再串行开始。
     */
    #authBlockedAt = new Map<string, number>();
    /**
     * 「插件#目标厂商」→ 最近一次跨源尝试失败的时间戳。
     *
     * 装了两个都做同一家的包（比如两个网易云音源）时，跨源那一级会对同一首要搜两遍，
     * 第二遍注定复制第一遍的失败。90 秒内不再问同一个组合；全部组合都在冷却里就退回全量，
     * 宁可慢也不把唯一能出声音的那家锁死。
     */
    #crossFailAt = new Map<string, number>();
    /**
     * 试听降级待换源清单（mediaKey）。
     * 播放器发现「实际时长只有试听长度」时打标，下一次解析先走跨源严格匹配。
     */
    #forceFullSource = new Set<string>();
    /** 已被原生判失败的音源链 → 冷却截止时间戳（毫秒）；重解析跳过，TTL 内有效 */
    #badSources = new Map<string, number>();

    /**
     * 标记「这首下次解析必须先找完整源」。
     * 只在试听降级时调用；标记在用过后自然消耗，不会影响之后的正常播放。
     */
    preferFullSource(item: MusicItem): void {
        this.#forceFullSource.add(mediaKey(item));
    }

    /**
     * 标记一条音源链本轮冷却（原生播放失败时由 slots 上报）。
     * TTL 内重解析跳过这条坏链，避免反复把同一首 403/416/半截文件交回退链；过期自动重新允许。
     */
    rejectSource(url: string | undefined): void {
        if (!url) {
            return;
        }
        this.#badSources.set(url, Date.now() + BAD_SOURCE_TTL_MS);
    }

    /** 该 URL 是否在坏源冷却中（顺手清掉已过期项） */
    #isBadSource(url: string): boolean {
        const until = this.#badSources.get(url);
        if (until === undefined) {
            return false;
        }
        if (Date.now() >= until) {
            this.#badSources.delete(url);
            return false;
        }
        return true;
    }

    async resolve(
        item: MusicItem,
        quality: QualityKey,
        opts?: ResolveOptions,
    ): Promise<SourceOutcome> {
        /*
         * 试听降级：给这首打一次「必须先找完整源」的标记。
         * 标记要进 key，否则会命中上一次缓存里的试听源，等于什么都没换。
         */
        const forcedFull = this.#forceFullSource.has(mediaKey(item));
        const key = `${sourceCacheKey(item, quality)}|${
            opts?.allowSimilarFallback === false ? 0 : 1
        }|${opts?.preferredLocalPath ?? ''}|${forcedFull ? 'full' : 'any'}`;
        const running = this.#inflight.get(key);
        if (running) {
            return running;
        }
        const startedAt = Date.now();
        const task = (async () => {
            const outcome = await this.#resolveInner(
                item,
                quality,
                forcedFull ? { ...opts, forcePreferredSource: true } : opts,
            );
            // 标记是一次性的：这一轮无论成没成，都别让它影响之后的播放
            if (forcedFull) {
                this.#forceFullSource.delete(mediaKey(item));
            }
            this.#diagnostics.noteResolve({
                ok: outcome.ok,
                reason: outcome.ok ? undefined : outcome.reason,
                vendor:
                    vendorOfItem(item as any) ?? String(item.platform ?? ''),
                title: `${item.title ?? ''} · ${item.artist ?? ''}`,
                durationMs: Date.now() - startedAt,
            });
            return outcome;
        })();
        this.#inflight.set(key, task);
        try {
            return await task;
        } finally {
            // 只清自己挂上去那条：期间若已被替换（理论上不会），别误删别人的
            if (this.#inflight.get(key) === task) {
                this.#inflight.delete(key);
            }
        }
    }

    async #resolveInner(
        item: MusicItem,
        quality: QualityKey,
        opts?: ResolveOptions,
    ): Promise<SourceOutcome> {
        // 缓存键既作解析结果 memo、又作 AudioItem.cacheKey（原生字节桶）：音质回退 / 相似歌拿到的结果标为不精确，
        // 原生不按它分桶、也不落盘。memo 不区分 allowSimilarFallback，目前只有播放（允许兜底）一个调用方
        const cacheKey = sourceCacheKey(item, quality);
        // 总预算在任何 I/O 之前起算：本地探测也是 I/O，不能白送它一段不计时的时间
        const deadline = Date.now() + RESOLVE_BUDGET_MS;
        // 显式路径优先，其次下载、扫描候选；同路径只探测一次，保留已知音质
        const preferredLocalPath = opts?.preferredLocalPath;
        const anchored = this.#mediaMeta.getLocalFiles(item);
        const localCandidates = [
            ...(preferredLocalPath
                ? [
                      anchored.find(
                          local => local.path === preferredLocalPath,
                      ) ?? { path: preferredLocalPath, quality: undefined },
                  ]
                : []),
            ...anchored.filter(local => local.path !== preferredLocalPath),
        ];
        for (const local of localCandidates) {
            if (!(await fileExists(local.path, deadline - Date.now()))) {
                continue;
            }
            // 本地文件恒 progressive；记进类型记忆表（覆盖旧的联网类型，如曾记 hls 后下载为本地）
            this.#cache.rememberStreamType(cacheKey, StreamType.Progressive);
            return {
                ok: true,
                source: {
                    source: { url: localAnchorToUri(local.path) },
                    streamType: StreamType.Progressive,
                    // 本地文件的实际音质；扫描来的文件无音质档概念，此时回显请求档
                    quality: local.quality ?? quality,
                },
            };
        }
        // 往下每条路都要花流量——缓存里那条 URL 也一样，放它照样是联网串流
        if (await this.#blockedByCellular(item)) {
            return { ok: false, reason: 'cellularBlocked' };
        }
        // 一切音源都交给插件：插件取到哪家就播哪家（原平台优先，取不到再在同歌手同歌范围内换源）。
        // 这里不做任何平台内置拦截，也不预筛曲目；都取不到才判无源，由上层跳过或停住重试。
        const resolved = await this.#resolveWithPlugins(
            item,
            quality,
            opts,
            cacheKey,
            deadline,
        );
        if (!resolved) {
            return { ok: false, reason: 'unavailable' };
        }
        // 解析最长可跑 20s，期间可能已从 Wi-Fi 切到流量；源还没开播，此时拦仍来得及
        if (await this.#blockedByCellular(item)) {
            return { ok: false, reason: 'cellularBlocked' };
        }
        return { ok: true, source: resolved };
    }

    /**
     * 插件解析（带 memo 去重）：主路径。原平台优先、换源（同歌手同歌）都在里面
     */
    async #resolveWithPlugins(
        item: MusicItem,
        quality: QualityKey,
        opts: ResolveOptions | undefined,
        cacheKey: string,
        deadline: number,
    ): Promise<ResolvedSource | null> {
        return this.#cache.resolveWith(cacheKey, async () => {
            const candidate = await this.#select(
                item,
                quality,
                opts ?? {},
                deadline,
            );
            if (
                candidate &&
                (candidate.similar || candidate.resolved.quality !== quality)
            ) {
                return {
                    ...candidate,
                    resolved: { ...candidate.resolved, approximate: true },
                };
            }
            return candidate;
        });
    }

    /**
     * 流量闸：开关关且当前连接要花流量即拦
     * unknown 一并拦——系统说「判不出来」不等于「不花流量」，赌错就是用户的流量
     */
    async #blockedByCellular(item: MusicItem): Promise<boolean> {
        if (this.#config.get('basic.useCelluarNetworkPlay') ?? false) {
            return false;
        }
        // 本地曲库的歌恒是 file://（localPlugin 直接回 item.url（0.x 旧条目为其记录的路径））：mediaMeta 锚点丢了也不该按联网拦，
        // 否则文件其实还在却提示「已关闭移动网络播放」，或文件真没了却报错原因
        if (isLocalPlatform(item.platform)) {
            return false;
        }
        if (this.#network === 'unknown') {
            await this.#probeNetwork();
        }
        return this.#network !== 'nonCellular';
    }

    /**
     * 补查一次当前网络：netinfo 订阅首报是异步的，冷启动自动续播正落在这个窗口里，
     * 不补查会把 Wi-Fi 误判成流量、一开机就拦掉续播
     * 查不出 / 超时一律维持 unknown（即拦），宁可误拦不误花流量
     */
    async #probeNetwork(): Promise<void> {
        let probed: NetworkClass;
        try {
            probed = await withTimeout(
                getNetworkClass(),
                NETWORK_PROBE_TIMEOUT_MS,
            );
        } catch {
            return;
        }
        // 等待期间订阅报了新值就以订阅为准：它比这次快照新
        if (this.#network === 'unknown') {
            this.#network = probed;
        }
    }

    async #select(
        item: MusicItem,
        quality: QualityKey,
        opts: ResolveOptions,
        deadline: number,
    ): Promise<Candidate | null> {
        // 每一级各自封顶：卡住的那级不该把后面「可能 300ms 就能出声音」的级一起耗死
        const perLevel = async <T>(task: Promise<T>): Promise<T | null> => {
            const cap = Math.min(LEVEL_TOTAL_CAP_MS, deadline - Date.now());
            if (cap <= 0) {
                return null;
            }
            try {
                return await withTimeout(task, cap);
            } catch {
                // 超时：按「这一级没拿到」处理，交给下一级（日志里那条 noteLevel 会记为 fail）
                return null;
            }
        };
        /*
         * 解析链现在有 5 级，但以前只有「成/不成」一个结果，
         * 出问题时无法回答「走到第几级、哪级失败」。
         * 这里给每级记一条诊断 span（stage=resolve.<level>），
         * 诊断页能直接看到链路，不用再靠猜。
         */
        const noteLevel = (
            level:
                | 'qqSwap'
                | 'direct'
                | 'soloPackage'
                | 'sameVendorSwap'
                | 'preferredCross'
                | 'embedded'
                | 'similar',
            ok: boolean,
            startedAt: number,
            vendorId?: string,
        ) => {
            const levelMs = Date.now() - startedAt;
            // 超过 800ms 的级写进运行日志：用户截图就能看出「卡在哪一级」，不必再导诊断包
            if (levelMs >= 800) {
                this.#sessionLog.record(
                    'player',
                    `链路 ${level} ${ok ? '成' : '败'} ${String(levelMs)}ms · ${
                        item.title
                    }`,
                );
            }
            this.#diagnostics.record({
                layer: 'L3',
                owner: ok ? 'app' : 'source',
                stage: `resolve.${level}`,
                status: ok ? 'ok' : 'fail',
                durationMs: Date.now() - startedAt,
                attempts: 1,
                vendor: vendorId,
                detail: ok ? undefined : '该级未取到可用源，已进入下一级',
            });
        };
        // 0. QQ 上游优先换源：实测 qq 取链分支整片失效（每首都要把四档音质轮流试完、白等 10s），
        //    直接先在同一插件里搜网易云的同一首，命中就省掉这 10 秒；搜不到再走原链路
        const parser = this.#plugins.pickSourcePlugin(item);
        const upstream = upstreamSourceOf(item);
        /*
         * 试听降级专用：先只问「主备播放源」（酷狗概念版 → 网易云），命中就换到完整源。
         * 这一级排在 direct 之前，是因为原源已经明确只给试听段，再问一遍还是试听段。
         */
        if (opts.forcePreferredSource && Date.now() < deadline) {
            const levelAt = Date.now();
            const strict = await perLevel(
                this.#tryStrictPlaybackSources(item, quality, deadline),
            );
            noteLevel('preferredCross', !!strict, levelAt, upstream);
            if (strict) {
                return { ...strict, similar: true };
            }
        }
        /** QQ 上游走过快路径：direct 那级再拿 QQ 的 id 打个 3.5s 超时是纯重复 */
        let triedQqSwap = false;
        if (parser && upstream === 'qq' && Date.now() < deadline) {
            triedQqSwap = true;
            const levelAt = Date.now();
            const swappedFirst = await perLevel(
                this.#resolveSamePluginOtherSource(
                    parser,
                    item,
                    upstream,
                    quality,
                    deadline,
                ),
            );
            noteLevel('qqSwap', !!swappedFirst, levelAt, upstream);
            if (swappedFirst) {
                return { ...swappedFirst, similar: true };
            }
        }
        /*
         * 投机并发：某厂商已进入「短期内连败、零成功」窗口时，direct 大概率还要等满超时。
         * 与其干等，不如同时开一条跨源严格匹配——两条都通时谁先回谁上，用户少等一个完整超时。
         * 只在厂商被判不健康时启用：正常情况下多打一次搜索是纯浪费流量。
         */
        /*
         * 未登录（或凭据过期）时，direct 那一级每首都只是把 1.3s 的 AUTH_REQUIRED 等一遍。
         * 既然已经知道这家短期内不会给链，就把跨源搜索**同时**发出去：
         * 两条都通时谁先回谁上，用户不必先赔掉一个完整超时。
         */
        const authBlocked =
            !!parser &&
            Date.now() - (this.#authBlockedAt.get(parser.platform) ?? 0) <
                AUTH_BLOCK_MEMORY_MS;
        const vendorSuspect = upstream
            ? this.#diagnostics.isVendorUnhealthy(upstream)
            : false;
        const speculativeCross =
            (vendorSuspect || authBlocked) && Date.now() < deadline
                ? this.#tryStrictPlaybackSources(item, quality, deadline).catch(
                      () => null,
                  )
                : null;
        // 1. 有效解析插件：配了替代源（且它能解析）就换成它喂同一 item，否则本插件（parser-swap，对齐 legacy）
        //    QQ 曲目已在 0 步走过同一插件的跨源搜索，这里再打一次 QQ id 只是重复同一轮搜索，跳过
        if (parser && !(triedQqSwap && upstream === 'qq')) {
            const levelAt = Date.now();
            const r = await perLevel(
                this.#tryPluginSource(parser, item, quality, deadline),
            );
            noteLevel('direct', !!r, levelAt, upstream);
            if (r) {
                return r;
            }
        }
        // 1a. 原曲所属源的插件没装（如 QQ 导入的歌）：直接交给唯一的「夏风Pro」包解析，
        //     它内部按歌名 + 歌手严格匹配，酷狗优先、网易云兜底；都对不上就返回 null
        if (!parser && Date.now() < deadline) {
            const solo = this.#plugins
                .getAll()
                .find(
                    p =>
                        p.platform === 'kugou-lite' &&
                        this.#plugins.isEnabled(p.platform) &&
                        p.supportedMethods.has('getMediaSource'),
                );
            if (solo) {
                const levelAt = Date.now();
                const r = await perLevel(
                    this.#tryPluginSource(solo, item, quality, deadline),
                );
                noteLevel(
                    'soloPackage',
                    !!r,
                    levelAt,
                    vendorOfItem(item as any),
                );
                if (r) {
                    return { ...r, similar: true };
                }
            }
        }
        // 1b. 同一插件内换源：酷狗/酷我等上游也可能整片失效（用户实测大量 10s 超时），
        //     而此时插件自身的网易云链路是好的 —— 用「歌名 + 歌手」在同一插件里搜一首网易云的同一首歌顶上。
        //     这一步只换音源、不换歌，队列里仍然是用户点的那首（标题一致的门槛由 pickSimilarMusic 把住）
        /*
         * 已判定「这家要登录」时跳过这一级：它和 direct 里的网易云兜底是同一轮搜索，
         * 串行跑等于把同一份搜索结果买两次单（真机每条失败链路白花 2~4s）。
         * 此时跨源严格匹配（speculative）已经在并发跑，直接去收它的结果即可。
         */
        if (
            parser &&
            upstream &&
            upstream !== 'netease' &&
            upstream !== 'qq' &&
            !authBlocked &&
            Date.now() < deadline
        ) {
            const levelAt = Date.now();
            const swapped = await perLevel(
                this.#resolveSamePluginOtherSource(
                    parser,
                    item,
                    upstream,
                    quality,
                    deadline,
                ),
            );
            noteLevel('sameVendorSwap', !!swapped, levelAt, upstream);
            if (swapped) {
                return { ...swapped, similar: true };
            }
        }
        // 1c. 主备播放源：酷狗概念版 → 网易云
        //     产品口径：播放只认这两家（酷狗优先）；原曲不在两家时按「歌名 + 歌手」严格匹配同一首，
        //     命中就换源播放（不放错歌），两家都没有才判无原声、交给上层置灰
        if (Date.now() < deadline) {
            const levelAt = Date.now();
            // 投机那条已经跑着：直接收它的结果，不重复发搜索
            const strict = await perLevel(
                speculativeCross ??
                    this.#tryStrictPlaybackSources(item, quality, deadline),
            );
            noteLevel('preferredCross', !!strict, levelAt, upstream);
            if (strict) {
                return { ...strict, similar: true };
            }
        }
        // 2. MusicItem 自带内嵌音源 / 直链兜底
        const embeddedAt = Date.now();
        const embedded = this.#tryEmbedded(item, quality);
        noteLevel('embedded', !!embedded, embeddedAt);
        if (embedded) {
            return embedded;
        }
        // 3. 相似歌兜底：跨启用插件模糊搜索换一首能播的（仅播放 + 配置开启）
        if (
            opts.allowSimilarFallback &&
            (this.#config.get('basic.tryChangeSourceWhenPlayFail') ?? false) &&
            Date.now() < deadline
        ) {
            const levelAt = Date.now();
            const r = await perLevel(this.#trySimilar(item, quality, deadline));
            noteLevel('similar', !!r, levelAt);
            if (r) {
                return { ...r, similar: true };
            }
        }
        return null;
    }

    /** 在给定插件上按音质回退链调 getMediaSource */
    async #tryPluginSource(
        plugin: Plugin,
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
    ): Promise<Candidate | null> {
        if (!plugin.supportedMethods.has('getMediaSource')) {
            return null;
        }
        // 这一级自己的封顶：别把整级预算花完，后面还有换源
        const levelDeadline = Math.min(
            deadline,
            Date.now() + DIRECT_LEVEL_CAP_MS,
        );
        // 失败过的链由 slots 上报进坏源冷却（rejectSource），下面逐档回退时 #isBadSource 跳过
        const direction = this.#config.get('basic.playQualityOrder') ?? 'asc';
        const order = getQualityFallbackOrder(quality, direction);
        for (const [index, q] of order.entries()) {
            if (Date.now() >= levelDeadline) {
                return null;
            }
            // 抛错只给链上第一档重试一次：后面各档单发。四档各打两遍会把一个坏插件放大成八次请求
            // （用户反馈「一秒几十个请求」的一层来源），而回退到下一档本身就是对同一后端的又一次尝试
            const result = await this.#callGetMediaSource(
                plugin,
                item,
                q,
                levelDeadline,
                index === 0,
            );
            if (result.kind === 'timeout') {
                return null; // 后端卡住：别的档走同一后端，再试只会耗光预算
            }
            if (result.kind === 'none' || result.kind === 'error') {
                // 需要登录 / 被风控：换音质只会换一次失败，直接让位给跨源。
                // 真机上是酷狗《枫》四档全 AUTH_REQUIRED，每档 1~2s，7s 预算烧完还没轮到网易云。
                if (result.kind === 'error' && result.authRequired) {
                    return null;
                }
                continue; // 这一档没有 / 这一档其它报错：换下一档
            }
            const ms = result.source;
            const source = buildAudioSource(ms);
            if (
                source &&
                (isUnsupportedStream(source.url) ||
                    this.#isBadSource(source.url))
            ) {
                // 平台引擎不支持该流（iOS 不播 DASH），或这条链刚被原生判失败：这一档跳过，换下一档/下一级回退
                continue;
            }
            if (source) {
                return {
                    resolved: {
                        source,
                        streamType: detectStreamType(source.url),
                        quality: ms.quality ?? q,
                        // 插件自报的出链平台优先（跨源兜底时它才是真相），
                        // 否则退回条目来源平台
                        originSource:
                            ms.originSource ||
                            upstreamSourceOf(item) ||
                            undefined,
                        ...(ms.swapped === true ? { swapped: true } : {}),
                        ...(ms.originArtwork
                            ? { originArtwork: ms.originArtwork }
                            : {}),
                        // 插件若知道「这链是哪个 id 出的」（网易云兜底必知），交给上层去做取词/取评论
                        ...(ms.originId
                            ? { originId: String(ms.originId) }
                            : {}),
                    },
                    maxAge:
                        ms.maxAge ??
                        mapLegacyCacheControlToMaxAge(
                            plugin.definition?.cacheControl,
                        ),
                };
            }
        }
        return null;
    }

    /**
     * 调 getMediaSource：超时按剩余预算裁剪；超时不重试（重试也会超时、白耗预算）；
     * 其它错误在 retryOnError 时 background 延时后重试一次，否则原样报 error 交回退链处理
     * 预算耗尽按 timeout 处理：没机会再试别的音质了
     */
    async #callGetMediaSource(
        plugin: Plugin,
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
        retryOnError: boolean,
    ): Promise<GetMediaSourceResult> {
        for (let attempt = 0; attempt < 2; attempt++) {
            const remaining = deadline - Date.now();
            if (remaining <= 0) {
                return { kind: 'timeout' };
            }
            // 插件调用单独记一条：以后能一眼分清「慢在插件请求」还是「慢在原生解码」
            const callAt = Date.now();
            const noteCall = (
                status: 'ok' | 'fail',
                code: string,
                why?: string,
            ) => {
                const ms = Date.now() - callAt;
                this.#diagnostics.record({
                    layer: 'L3',
                    owner: status === 'ok' ? 'plugin' : 'network',
                    stage: 'plugin.getMediaSource',
                    status,
                    durationMs: ms,
                    attempts: attempt + 1,
                    vendor: upstreamSourceOf(item) || undefined,
                    errorCode: code,
                    // 插件自报的失败原因要落进 detail：Toast 只能看到最终 outcome.reason='unavailable'，
                    // 用户想知道「是没收录还是要会员」全靠这条原文
                    detail: `${quality} · ${plugin.platform}${
                        why ? ` · ${why}` : ''
                    }`,
                });
                if (ms >= 800) {
                    this.#sessionLog.record(
                        'player',
                        `插件取链 ${status === 'ok' ? '成' : '败'} ${String(
                            ms,
                        )}ms · ${plugin.platform} · ${quality} · ${item.title}`,
                    );
                }
            };
            try {
                const source = await withTimeout(
                    plugin.methods.getMediaSource(item, quality),
                    Math.min(GETMEDIASOURCE_TIMEOUT_MS, remaining),
                );
                if (source) {
                    noteCall('ok', 'OK');
                    this.#authBlockedAt.delete(plugin.platform);
                    return { kind: 'source', source };
                }
                noteCall('fail', 'EMPTY');
                return { kind: 'none' };
            } catch (e) {
                if (e instanceof TimeoutError) {
                    noteCall('fail', 'TIMEOUT');
                    return { kind: 'timeout' };
                }
                // 插件抛出的错误文案里带登录语义（"请登录"/"登录态"/"token"…）时，
                // 这一家的每一档都会是同一个错，别把四档都试完
                const msg = String((e as Error)?.message ?? e);
                const authRequired =
                    /登录|登陆|token|未授权|请先\s*login/i.test(msg);
                if (authRequired) {
                    this.#authBlockedAt.set(plugin.platform, Date.now());
                }
                noteCall(
                    'fail',
                    authRequired ? 'AUTH_REQUIRED' : 'METHOD_FAIL',
                    msg,
                );
                if (
                    retryOnError &&
                    !authRequired &&
                    attempt === 0 &&
                    deadline - Date.now() > RETRY_DELAY_MS
                ) {
                    await delay(RETRY_DELAY_MS, { runInBackground: true });
                } else {
                    return { kind: 'error', authRequired };
                }
            }
        }
        return { kind: 'error' };
    }

    /** MusicItem 自带的内嵌音源（item.source[q]）或直链（item.url）兜底 */
    #tryEmbedded(item: MusicItem, quality: QualityKey): Candidate | null {
        const direction = this.#config.get('basic.playQualityOrder') ?? 'asc';
        for (const q of getQualityFallbackOrder(quality, direction)) {
            // 内嵌音源（source[q]，可能带 headers）优先
            const embed = item.source?.[q];
            const embedSource = embed ? buildAudioSource(embed) : null;
            if (
                embed &&
                embedSource &&
                !isUnsupportedStream(embedSource.url) &&
                !this.#isBadSource(embedSource.url)
            ) {
                return {
                    resolved: {
                        source: embedSource,
                        streamType: detectStreamType(embedSource.url),
                        quality: embed.quality ?? q,
                    },
                    maxAge: embed.maxAge,
                };
            }
            // 静态音质表里的直链（qualities[q].url，legacy 路径）
            const qualityUrl = item.qualities?.[q]?.url;
            const qualitySource =
                typeof qualityUrl === 'string'
                    ? buildAudioSource({ url: qualityUrl })
                    : null;
            if (
                qualitySource &&
                !isUnsupportedStream(qualitySource.url) &&
                !this.#isBadSource(qualitySource.url)
            ) {
                return {
                    resolved: {
                        source: qualitySource,
                        streamType: detectStreamType(qualitySource.url),
                        quality: q,
                    },
                };
            }
        }
        const direct =
            typeof item.url === 'string'
                ? buildAudioSource({ url: item.url })
                : null;
        if (
            direct &&
            !isUnsupportedStream(direct.url) &&
            !this.#isBadSource(direct.url)
        ) {
            return {
                resolved: {
                    source: direct,
                    streamType: detectStreamType(direct.url),
                    // 通用直链无音质信息，归 standard（对齐 legacy），不冒充请求音质
                    quality: 'standard',
                },
            };
        }
        return null;
    }

    /**
     * 同一插件内换源：用「歌名 + 歌手」搜一遍，优先网易云候选（该插件唯一稳定可取的链路），
     * 其次其它与当前上游不同的候选；标题必须真的像（pickSimilarMusic 把门槛），否则宁可失败也不播错歌。
     */
    async #resolveSamePluginOtherSource(
        plugin: Plugin,
        item: MusicItem,
        currentUpstream: string,
        quality: QualityKey,
        deadline: number,
    ): Promise<Candidate | null> {
        if (!plugin.supportedMethods.has('search')) {
            return null;
        }
        const title = similarSearchTitle(item);
        if (!title) {
            return null;
        }
        const artist = String(item.artist ?? '')
            .split(/[、,，/]/)[0]
            ?.trim();
        const plainTitle = stripVersionSuffix(title);
        // 多轮检索：先「歌名 + 歌手」，无果再只搜歌名，最后按去掉 Live/伴奏 等后缀的歌名搜
        const queries: string[] = [];
        if (artist) {
            queries.push(`${title} ${artist}`);
        }
        queries.push(title);
        if (plainTitle !== title) {
            queries.push(artist ? `${plainTitle} ${artist}` : plainTitle);
        }
        const strippedTarget =
            plainTitle !== title
                ? ({ ...item, title: plainTitle } as MusicItem)
                : null;
        for (const query of queries) {
            if (Date.now() >= deadline) {
                return null;
            }
            let candidates: MusicItem[];
            try {
                const remaining = deadline - Date.now();
                if (remaining <= 0) {
                    return null;
                }
                const result = await withTimeout(
                    plugin.methods.search(query, 1, 'music'),
                    Math.min(SEARCH_TIMEOUT_MS, remaining),
                );
                candidates = (result?.data ?? []).slice(
                    0,
                    SAME_PLATFORM_CANDIDATES,
                );
            } catch {
                continue;
            }
            const pool = candidates.filter(
                c => upstreamSourceOf(c) !== currentUpstream,
            );
            if (!pool.length) {
                continue;
            }
            // 网易云优先：这条链路实测可用，其它上游大概率同样挂
            const ordered = [
                ...pool.filter(c => upstreamSourceOf(c) === 'netease'),
                ...pool.filter(c => upstreamSourceOf(c) !== 'netease'),
            ];
            for (const candidate of ordered) {
                if (Date.now() >= deadline) {
                    return null;
                }
                // 换源只认「同歌手」：宁可这首没源，也不能播成别人唱的版本（用户明确要求）
                // 先按原歌名比；原版搜不到时才允许「去掉 Live/伴奏 后缀」的次一级比较
                let match = pickSameSongStrict(item, [candidate]);
                if (!match && strippedTarget) {
                    match = pickSameSongStrict(strippedTarget, [candidate]);
                }
                if (!match) {
                    continue;
                }
                const r = await this.#tryPluginSource(
                    plugin,
                    match,
                    quality,
                    deadline,
                );
                if (r) {
                    // 标成换源：播放页据此显示「来自 XX（换源）」
                    return {
                        ...r,
                        resolved: {
                            ...r.resolved,
                            originSource:
                                upstreamSourceOf(match) ||
                                r.resolved.originSource,
                            swapped: true,
                            // 严格同曲命中：match 的 id 就是实际出声那条，歌词 / 评论按它直取
                            originId: String(match.id ?? ''),
                            originExact: true,
                        },
                    };
                }
            }
        }
        return null;
    }

    /** 在别的插件里搜同一首、取最佳匹配、再解析其音源 */
    async #resolveForeign(
        plugin: Plugin,
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
    ): Promise<Candidate | null> {
        if (
            !plugin.supportedMethods.has('search') ||
            !plugin.supportedMethods.has('getMediaSource')
        ) {
            return null;
        }
        const query = similarSearchTitle(item);
        if (!query) {
            return null;
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) {
            return null;
        }
        let candidates: MusicItem[];
        try {
            const result = await withTimeout(
                plugin.methods.search(query, 1, 'music'),
                Math.min(SEARCH_TIMEOUT_MS, remaining),
            );
            candidates = (result?.data ?? []).slice(0, SIMILAR_CANDIDATES);
        } catch {
            return null;
        }
        const match = pickSimilarMusic(item, candidates);
        if (!match) {
            return null;
        }
        const r = await this.#tryPluginSource(plugin, match, quality, deadline);
        if (!r) {
            return null;
        }
        // 相似歌是「猜」出来的同一首：id 不能当精确身份用于取词/取评论
        return {
            ...r,
            resolved: {
                ...r.resolved,
                originId: String(match.id ?? ''),
                originExact: false,
            },
        };
    }

    /**
     * 主备播放源（酷狗概念版 → 网易云）：严格同名同歌手才换源播放。
     * 与相似歌兜底的区别：这里**绝不拿不同版本凑数**，宁可判无原声。
     */
    async #tryStrictPlaybackSources(
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
    ): Promise<Candidate | null> {
        /*
         * 跨源同曲换源：优先内置两家（酷狗概念版 → 网易云），
         * 之后按插件列表顺序接上所有「能搜 + 能取链」的其它插件。
         * 这样用户自己导入的任意插件也能参与兜底，不会因为不在预置名单里就永远不被尝试。
         */
        const preferred = ['kugou-lite', 'netease'];
        /*
         * 这里按「厂商」而不是「插件标识」排重。
         * 真机日志里 `resolve.preferredCross 1ms` 就是这里踩的坑：条目被 normalizer 盖成
         * platform=kugou-lite，而机器上只装了「夏风Pro」这一个包 —— 旧写法 `p.platform !== item.platform`
         * 把唯一的包也排掉，ordered 为空，级别瞬间返回空，等于这一级从来没跑过。
         * 一个包内部可以装多家厂商（酷狗/网易云/QQ），所以应该按条目的真实厂商 originVendor 排重，
         * 把包留给候选池去过滤。
         */
        const originVendor = vendorOfItem(item as any) ?? '';
        const usable = this.#plugins
            .getAll()
            .filter(
                p =>
                    p.platform !== originVendor &&
                    this.#plugins.isEnabled(p.platform) &&
                    p.supportedMethods.has('search') &&
                    p.supportedMethods.has('getMediaSource'),
            );
        const ordered = [
            ...preferred
                .map(name => usable.find(p => p.platform === name))
                .filter((p): p is NonNullable<typeof p> => !!p),
            ...usable.filter(p => !preferred.includes(p.platform)),
        ];
        // 同厂商多包去重：最近在这家失败过的组合先绕开；全都冷却中才退回全量（不锁死）
        const cooled = (p: { platform: string }) =>
            Date.now() -
                (this.#crossFailAt.get(`${p.platform}#${originVendor}`) ?? 0) <
            CROSS_FAIL_MEMORY_MS;
        const fresh = ordered.filter(p => !cooled(p));
        const queue = fresh.length ? fresh : ordered;
        for (const plugin of queue) {
            if (Date.now() >= deadline) {
                continue;
            }
            const platform = plugin.platform;
            const query = similarSearchTitle(item);
            if (!query) {
                continue;
            }
            const remaining = deadline - Date.now();
            if (remaining <= 0) {
                return null;
            }
            const attemptStart = Date.now();
            let candidates: MusicItem[] = [];
            try {
                const result = await withTimeout(
                    plugin.methods.search(query, 1, 'music'),
                    Math.min(SEARCH_TIMEOUT_MS, remaining),
                );
                candidates = (result?.data ?? []).slice(0, 10);
            } catch {
                this.#crossFailAt.set(
                    `${plugin.platform}#${originVendor}`,
                    Date.now(),
                );
                continue;
            }
            // 熔断：窗口内该厂商连续失败且 0 成功 → 先绕开，别让它把整次解析拖死；
            // 全部候选都不健康时退回全量，宁可慢也不直接判无源
            // 候选池剔掉「本曲原厂」的歌：那家刚刚整片失败，再拿它的 id 去取链只是复制一次失败
            const pool0 = candidates.filter(
                c => (vendorOfItem(c as any) ?? '') !== originVendor,
            );
            const healthy = pool0.filter(
                c =>
                    !this.#diagnostics.isVendorUnhealthy(
                        vendorOfItem(c as any) ?? '',
                    ),
            );
            const pool = healthy.length ? healthy : pool0;
            const match = pickSameSongStrict(item, pool);
            if (!match) {
                // 搜到货但没有严格同曲：这个组合对「这首歌」没解，冷却一段再重试（下一首不受影响）
                this.#crossFailAt.set(
                    `${plugin.platform}#${originVendor}`,
                    Date.now(),
                );
                continue;
            }
            const resolved = await this.#tryPluginSource(
                plugin,
                { ...match, platform: platform as MusicItem['platform'] },
                quality,
                deadline,
            );
            if (resolved) {
                this.#crossFailAt.delete(`${plugin.platform}#${originVendor}`);
                // 该厂商取链成功：记一次健康，解除熔断计数
                this.#diagnostics.noteResolve({
                    ok: true,
                    vendor: vendorOfItem(match as any),
                    durationMs: Date.now() - attemptStart,
                    title: `${match.title ?? ''} · ${match.artist ?? ''}`,
                });
                return {
                    ...resolved,
                    resolved: {
                        ...resolved.resolved,
                        originSource: platform,
                        swapped: true,
                        originId: String(match.id ?? ''),
                        originExact: true,
                    },
                };
            }
            this.#crossFailAt.set(
                `${plugin.platform}#${originVendor}`,
                Date.now(),
            );
            // 取链失败也按厂商记一次，连续失败才能触发熔断
            this.#diagnostics.noteResolve({
                ok: false,
                reason: 'unavailable',
                vendor: vendorOfItem(match as any),
                durationMs: Date.now() - attemptStart,
                title: `${match.title ?? ''} · ${match.artist ?? ''}`,
            });
        }
        return null;
    }

    /** 相似歌兜底：遍历启用的其它插件，第一个能解析出源的胜出 */
    async #trySimilar(
        item: MusicItem,
        quality: QualityKey,
        deadline: number,
    ): Promise<Candidate | null> {
        const others = this.#plugins
            .getAll()
            .filter(
                p =>
                    p.platform !== item.platform &&
                    this.#plugins.isEnabled(p.platform) &&
                    p.supportedMethods.has('search') &&
                    p.supportedMethods.has('getMediaSource'),
            );
        for (const plugin of others) {
            if (Date.now() >= deadline) {
                return null;
            }
            const r = await this.#resolveForeign(
                plugin,
                item,
                quality,
                deadline,
            );
            if (r) {
                return r;
            }
        }
        return null;
    }
}
