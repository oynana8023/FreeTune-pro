/**
 * 诊断中心（P0 MVP）
 *
 * 目的：任何一次"没成功"都能自证归属——网络 / 源站 / 插件 / 软件。
 *
 * 设计：
 * - 每次用户动作一个 traceId，内部若干 span（阶段 + 耗时 + 结果）
 * - 插件方法调用统一在 `callPluginMethod` 里打点；播放解析在 SourceResolver 打点
 * - 失败按规则分层（L1~L5），自动给出归属标签
 * - 内存环形缓冲，供诊断页展示与导出；默认只记录结构化小对象
 * - 不写任何凭据：cookie/token/dfid 一律脱敏
 *
 * 注意：core 层不得依赖 ft 层。这里只做数据与规则，UI 在 ft 侧读快照。
 */

import { getObject, getOrCreateMMKV, setObject } from "@/infra/storage";

const HIST_STORE_NAME = "freetune_diag";
const HIST_KEY = "diag.failures.v1";
/** 完整链路归档：失败列表只能回答「哪些失败」，这条能回答「当时走到哪一步」 */
const HIST_SPANS_KEY = "diag.spans.v1";
/** 按天归档的链路（v2）：单 key 只有 200 条，跨天排查会断，所以一天一个 key */
const HIST_SPANS_DAY_PREFIX = "diag.spans.v2:";
const HIST_SPAN_LIMIT = 200;
/** 保留天数：今天 + 前 1 天 + 前 2 天；再老就删，别把 MMKV 撑大 */
const HIST_SPAN_KEEP_DAYS = 3;

let persistTimer: ReturnType<typeof setTimeout> | undefined;

/** 本地日期（YYYY-MM-DD）：按用户看到的「今天」分桶，不用 UTC 免得跨时区对不上 */
function localDayKey(offsetDays = 0): string {
    const d = new Date();
    d.setDate(d.getDate() - offsetDays);
    const m = `${d.getMonth() + 1}`.padStart(2, "0");
    const day = `${d.getDate()}`.padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
}

function schedulePersist() {
    if (persistTimer) {
        return;
    }
    persistTimer = setTimeout(() => {
        persistTimer = undefined;
        try {
            const store = getOrCreateMMKV(HIST_STORE_NAME);
            const failures = diagnostics.getRecentFailures(60);
            setObject(store, HIST_KEY, failures);
            // 同时归档最近链路：重启后仍能还原一次播放 / 解析的全过程
            if (!setObject(store, `${HIST_SPANS_DAY_PREFIX}${localDayKey()}`, diagnostics.getRecentSpans(HIST_SPAN_LIMIT))) {
                // 按天 key 写失败就退回老 key，至少保证这次能被看到
                setObject(store, HIST_SPANS_KEY, diagnostics.getRecentSpans(HIST_SPAN_LIMIT));
            }
            pruneSpanDays(store);
        } catch {
            // 磁盘不可写就放弃，不影响运行
        }
    }, 1500);
}

/**
 * 只留最近 3 天的 span 归档。
 * 用 getAllKeys 前缀匹配而不是记一个索引键：索引键一旦与实际写过的 key 脱同步就会漏删。
 */
function pruneSpanDays(store: ReturnType<typeof getOrCreateMMKV>) {
    try {
        const keys = store.getAllKeys().filter(k => k.startsWith(HIST_SPANS_DAY_PREFIX));
        if (keys.length <= HIST_SPAN_KEEP_DAYS) {
            return;
        }
        const keep = new Set(
            Array.from({ length: HIST_SPAN_KEEP_DAYS }, (_, i) => `${HIST_SPANS_DAY_PREFIX}${localDayKey(i)}`),
        );
        for (const key of keys) {
            if (!keep.has(key)) {
                store.remove(key);
            }
        }
    } catch {
        // 清理失败不影响记录
    }
}

export type DiagLayer = "L1" | "L2" | "L3" | "L4" | "L5";
export type DiagOwner = "network" | "source" | "plugin" | "app";
export type DiagStatus = "ok" | "fail" | "degraded";

export interface DiagSpan {
    id: number;
    traceId: string;
    at: number;
    layer: DiagLayer;
    owner: DiagOwner;
    /** 具体平台（kugou/netease/qq/…） */
    vendor?: string;
    /** 插件标识 */
    plugin?: string;
    method?: string;
    /** 用户可读阶段名 */
    stage: string;
    status: DiagStatus;
    errorCode?: string;
    httpStatus?: number;
    durationMs: number;
    attempts: number;
    detail?: string;
}

export interface DiagSummary {
    total: number;
    failures: number;
    byLayer: Record<DiagLayer, number>;
    byOwner: Record<DiagOwner, number>;
    byPlugin: Array<{ plugin: string; count: number }>;
    byVendor: Array<{ vendor: string; success: number; fail: number; p95: number }>;
    recent: DiagSpan[];
}

const MAX_SPANS = 3000;
const MAX_RECENT = 60;

/** 版权/付费墙特征：源站明确说这首歌「放不了」，与「该登录」是两回事 */
const COPYRIGHT_MARKERS = ["版权", "无版权", "copyri", "试听", "not free", "付费"];
/** 需要凭证特征：登录态缺失 / token 过期 / VIP 墙 */
const AUTH_MARKERS = ["login", "登录", "token", "1001", "vip", "会员", "auth_expired"];
/** 已知风控/鉴权特征：命中即判源站 */
const SOURCE_MARKERS = [
    "-462",
    "20028",
    "1001", // 酷狗 token 过期
    "privacy error",
    "risk",
    "验证码",
    "login",
    "未登录",
    "登录已失效",
    "vip",
    "版权",
    "地区",
    "403",
    "forbidden",
    "403 forbidden",
];

const NETWORK_MARKERS = [
    "timeout",
    "timed out",
    "econnreset",
    "econnrefused",
    "enotfound",
    "network request failed",
    "network error",
    "socket",
    "dns",
    "tls",
    "certificate",
    "aborted",
];

const SHAPE_MARKERS = [
    "bad shape",
    "结构",
    "musiclist",
    "cannot read",
    "undefined is not",
    "is not a function",
    "json",
];

function redact(text: string): string {
    return String(text ?? "")
        .replace(/(token|key|sign|auth|cookie|dfid|userid|mid)=[^&\s]+/gi, "$1=***")
        .replace(/\b[0-9a-f]{32,}\b/gi, "***")
        .slice(0, 600);
}

function matchAny(haystack: string, needles: string[]): boolean {
    const text = haystack.toLowerCase();
    return needles.some(n => text.includes(n.toLowerCase()));
}

/** 根据阶段 + 错误文本推断层与归属；规则顺序即优先级 */
export function classify(input: {
    stage: string;
    error?: unknown;
    httpStatus?: number;
    resultEmpty?: boolean;
    resultBadShape?: boolean;
}): { layer: DiagLayer; owner: DiagOwner; code: string } {
    const raw =
        input.error instanceof Error
            ? `${input.error.name}: ${input.error.message}`
            : String(input.error ?? "");
    const text = `${input.stage} ${raw}`;

    if (input.error) {
        if (matchAny(text, NETWORK_MARKERS)) {
            return { layer: "L1", owner: "network", code: "NET_TIMEOUT" };
        }
        // 先分「放不了」与「没登录」：前者重试无意义，后者补登录就能救
        if (matchAny(text, COPYRIGHT_MARKERS)) {
            return { layer: "L2", owner: "source", code: "COPYRIGHT" };
        }
        if (matchAny(text, AUTH_MARKERS)) {
            return { layer: "L2", owner: "source", code: "AUTH_REQUIRED" };
        }
        if (matchAny(text, SOURCE_MARKERS)) {
            return { layer: "L2", owner: "source", code: "RISK" };
        }
        if (input.resultBadShape || matchAny(text, SHAPE_MARKERS)) {
            return { layer: "L3", owner: "plugin", code: "BAD_SHAPE" };
        }
        return { layer: "L3", owner: "plugin", code: "METHOD_FAIL" };
    }
    if (input.httpStatus && input.httpStatus >= 400) {
        return input.httpStatus >= 500
            ? { layer: "L1", owner: "network", code: "NET_TIMEOUT" }
            : { layer: "L2", owner: "source", code: "RATE_LIMIT" };
    }
    if (input.resultBadShape) {
        return { layer: "L3", owner: "plugin", code: "BAD_SHAPE" };
    }
    if (input.resultEmpty) {
        return { layer: "L2", owner: "source", code: "EMPTY_DATA" };
    }
    return { layer: "L4", owner: "app", code: "OK" };
}

export function ownerLabel(owner: DiagOwner): string {
    switch (owner) {
        case "network":
            return "网络";
        case "source":
            return "源站";
        case "plugin":
            return "插件";
        default:
            return "软件";
    }
}

class Diagnostics {
    #spans: DiagSpan[] = [];
    #seq = 0;
    #traceSeq = 0;
    #listeners = new Set<() => void>();
    #health = new Map<
        string,
        { success: number; fail: number; durations: number[] }
    >();
    #currentTrace: string | null = null;

    /** 开始一次用户动作；后续 span 自动挂到同一 trace */
    startTrace(): string {
        this.#traceSeq += 1;
        this.#currentTrace = `t${this.#traceSeq}-${Date.now().toString(36)}`;
        return this.#currentTrace;
    }

    /** 结束当前动作 */
    endTrace(): void {
        this.#currentTrace = null;
    }

    record(span: Omit<DiagSpan, "id" | "at" | "traceId"> & { traceId?: string }): void {
        const entry: DiagSpan = {
            id: (this.#seq += 1),
            at: Date.now(),
            traceId: span.traceId ?? this.#currentTrace ?? `bg-${this.#seq}`,
            ...span,
            detail: span.detail ? redact(span.detail) : undefined,
        };
        this.#spans.push(entry);
        if (this.#spans.length > MAX_SPANS) {
            this.#spans.splice(0, this.#spans.length - MAX_SPANS);
        }
        if (entry.vendor) {
            const stat = this.#health.get(entry.vendor) ?? {
                success: 0,
                fail: 0,
                durations: [],
            };
            if (entry.status === "ok") stat.success += 1;
            if (entry.status === "fail") stat.fail += 1;
            stat.durations.push(entry.durationMs);
            if (stat.durations.length > 30) stat.durations.shift();
            this.#health.set(entry.vendor, stat);
        }
        if (entry.status === "fail") {
            schedulePersist();
        }
        this.#emit();
    }

    /** 插件方法调用打点：所有插件能力都从这里过 */
    notePluginCall(input: {
        plugin: string;
        method: string;
        durationMs: number;
        error?: unknown;
        httpStatus?: number;
        resultEmpty?: boolean;
        resultBadShape?: boolean;
    }): void {
        const verdict = classify({
            stage: input.method,
            error: input.error,
            httpStatus: input.httpStatus,
            resultEmpty: input.resultEmpty,
            resultBadShape: input.resultBadShape,
        });
        this.record({
            layer: verdict.layer,
            owner: verdict.owner,
            plugin: input.plugin,
            method: input.method,
            stage: input.method,
            status: input.error ? "fail" : "ok",
            errorCode: verdict.code,
            httpStatus: input.httpStatus,
            durationMs: input.durationMs,
            attempts: 1,
            detail: input.error
                ? input.error instanceof Error
                    ? input.error.message
                    : String(input.error)
                : undefined,
        });
    }

    /** 播放解析结果打点：失败时能说明哪一级失败 */
    noteResolve(input: {
        vendor?: string;
        plugin?: string;
        ok: boolean;
        reason?: string;
        durationMs: number;
        title?: string;
    }): void {
        const failed = !input.ok;
        const verdict = failed
            ? input.reason === "unavailable"
                ? {
                      layer: "L2" as DiagLayer,
                      owner: "source" as DiagOwner,
                      code: "EMPTY_DATA",
                  }
                : input.reason === "cellularBlocked"
                  ? {
                        layer: "L4" as DiagLayer,
                        owner: "app" as DiagOwner,
                        code: "CELLULAR_BLOCKED",
                    }
                  : classify({ stage: "播放解析", error: input.reason })
            : { layer: "L4" as DiagLayer, owner: "app" as DiagOwner, code: "OK" };
        this.record({
            layer: verdict.layer,
            owner: verdict.owner,
            vendor: input.vendor,
            plugin: input.plugin,
            stage: "播放解析",
            status: input.ok ? "ok" : "fail",
            errorCode: failed ? verdict.code : undefined,
            durationMs: input.durationMs,
            attempts: 1,
            detail: [input.title, input.reason].filter(Boolean).join(" · "),
        });
    }

    getRecentFailures(limit = MAX_RECENT): DiagSpan[] {
        return this.#spans
            .filter(s => s.status === "fail")
            .slice(-limit)
            .reverse();
    }

    getAll(): DiagSpan[] {
        return [...this.#spans];
    }

    summary(): DiagSummary {
        const byLayer: Record<DiagLayer, number> = {
            L1: 0,
            L2: 0,
            L3: 0,
            L4: 0,
            L5: 0,
        };
        const byOwner: Record<DiagOwner, number> = {
            network: 0,
            source: 0,
            plugin: 0,
            app: 0,
        };
        const plugins = new Map<string, number>();
        let failures = 0;
        this.#spans.forEach(s => {
            if (s.status !== "fail") return;
            failures += 1;
            byLayer[s.layer] += 1;
            byOwner[s.owner] += 1;
            if (s.plugin) plugins.set(s.plugin, (plugins.get(s.plugin) ?? 0) + 1);
        });
        const byVendor = [...this.#health.entries()].map(([vendor, stat]) => {
            const sorted = [...stat.durations].sort((a, b) => a - b);
            const p95 =
                sorted.length > 0
                    ? (sorted[Math.floor(sorted.length * 0.95) - 1] ??
                      sorted[sorted.length - 1] ??
                      0)
                    : 0;
            return { vendor, success: stat.success, fail: stat.fail, p95 };
        });
        return {
            total: this.#spans.length,
            failures,
            byLayer,
            byOwner,
            byPlugin: [...plugins.entries()]
                .map(([plugin, count]) => ({ plugin, count }))
                .sort((a, b) => b.count - a.count),
            byVendor,
            recent: this.getRecentFailures(),
        };
    }

    /** 人读摘要：复制给开发者用 */
    formatReport(meta?: { version?: string; platform?: string }): string {
        const s = this.summary();
        const lines: string[] = [];
        lines.push("FreeTune 诊断摘要");
        if (meta?.version) lines.push(`版本：${meta.version}`);
        if (meta?.platform) lines.push(`设备：${meta.platform}`);
        lines.push(
            `总计 ${s.total} 条，失败 ${s.failures} 条｜网络 ${s.byOwner.network}｜源站 ${s.byOwner.source}｜插件 ${s.byOwner.plugin}｜软件 ${s.byOwner.app}`,
        );
        if (s.byPlugin.length) {
            // 「涉及」而不是「插件失败」：这些失败里多数是源站无源/版权（owner=source），
            // 只是由哪个插件报出来的。写成「插件失败」会与上面「插件 0」自相矛盾。
            lines.push(
                `涉及插件：${s.byPlugin.map(p => `${p.plugin}(${p.count})`).join("、")}`,
            );
        }
        if (s.byVendor.length) {
            lines.push(
                `来源健康：${s.byVendor
                    .map(v => `${v.vendor} 成功${v.success}/失败${v.fail}/p95 ${v.p95}ms`)
                    .join("；")}`,
            );
        }
        s.recent.slice(0, 15).forEach((span, i) => {
            lines.push(
                `${i + 1}. [${span.layer}/${ownerLabel(span.owner)}] ${span.stage}${
                    span.method ? `·${span.method}` : ""
                } · ${span.errorCode ?? ""} · ${span.durationMs}ms${
                    span.detail ? ` · ${span.detail}` : ""
                }`,
            );
        });
        return lines.join("\n");
    }

    clear(): void {
        this.#spans = [];
        this.#health.clear();
        try {
            const store = getOrCreateMMKV(HIST_STORE_NAME);
            setObject(store, HIST_KEY, undefined);
            setObject(store, HIST_SPANS_KEY, undefined);
        } catch {
            // 存储不可用时只清内存
        }
        this.#emit();
    }

    /**
     * 短期内某厂商是否整体不可用：窗口内失败 ≥ fails 且 0 成功。
     * 用于播放选源降级——不因单曲失败就判死，但连续多次失败就先绕开。
     */
    isVendorUnhealthy(vendor: string, fails = 3, windowMs = 5 * 60 * 1000): boolean {
        const now = Date.now();
        let failed = 0;
        let succeeded = 0;
        for (let i = this.#spans.length - 1; i >= 0; i -= 1) {
            const span = this.#spans[i];
            if (!span || now - span.at > windowMs) {
                break;
            }
            if (span.vendor !== vendor) {
                continue;
            }
            if (span.status === "fail") failed += 1;
            if (span.status === "ok") succeeded += 1;
        }
        return failed >= fails && succeeded === 0;
    }

    /** 最近 n 条 span（供归档使用） */
    getRecentSpans(limit = HIST_SPAN_LIMIT): DiagSpan[] {
        return this.#spans.slice(-limit);
    }

    /** 归档的可用日期（新→旧），供诊断页按天查看 */
    getArchivedSpanDays(): string[] {
        try {
            const store = getOrCreateMMKV(HIST_STORE_NAME);
            const days = new Set<string>();
            for (const key of store.getAllKeys()) {
                if (key.startsWith(HIST_SPANS_DAY_PREFIX)) {
                    days.add(key.slice(HIST_SPANS_DAY_PREFIX.length));
                }
            }
            if (!days.size && store.getString(HIST_SPANS_KEY)) {
                days.add("legacy");
            }
            return [...days].sort().reverse();
        } catch {
            return [];
        }
    }

    /** 某一天的归档链路；不传日期时取最近一天 */
    getArchivedSpansForDay(day?: string): DiagSpan[] {
        try {
            const store = getOrCreateMMKV(HIST_STORE_NAME);
            const days = this.getArchivedSpanDays();
            const target = day ?? days[0];
            if (!target) return [];
            if (target === "legacy") {
                return getObject<DiagSpan[]>(store, HIST_SPANS_KEY) ?? [];
            }
            return getObject<DiagSpan[]>(store, `${HIST_SPANS_DAY_PREFIX}${target}`) ?? [];
        } catch {
            return [];
        }
    }

    /** 上次运行归档的链路（重启后仍可回看）：等价于「最近一天的归档」 */
    getArchivedSpans(): DiagSpan[] {
        return this.getArchivedSpansForDay();
    }

    /** 上次运行留下的失败记录（进程重启后仍能看，用于判断"是不是每次开机都坏"） */
    getPersistedFailures(): DiagSpan[] {
        try {
            const list = getObject<DiagSpan[]>(getOrCreateMMKV(HIST_STORE_NAME), HIST_KEY);
            return Array.isArray(list) ? list : [];
        } catch {
            return [];
        }
    }

    subscribe(fn: () => void): () => void {
        this.#listeners.add(fn);
        return () => this.#listeners.delete(fn);
    }

    #emit(): void {
        this.#listeners.forEach(fn => {
            try {
                fn();
            } catch {
                // 订阅者异常不能影响记录
            }
        });
    }
}

export const diagnostics = new Diagnostics();

/** 标准错误码：插件作者可 throw 带 code 的错误，App 直接拿来归属 */
export class SourceError extends Error {
    constructor(
        public code:
            | "AUTH_REQUIRED"
            | "AUTH_EXPIRED"
            | "RATE_LIMIT"
            | "RISK_CONTROL"
            | "REGION_LIMIT"
            | "EMPTY_DATA"
            | "BAD_SHAPE",
        message: string,
    ) {
        super(message);
        this.name = "SourceError";
    }
}
