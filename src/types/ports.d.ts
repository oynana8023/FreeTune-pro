/**
 * core 协作端口契约（全局叶子，type-only）
 *
 * 跨子系统只依赖这里的窄接口；运行时实例由 app/container 装配注入。
 * 不在 core 兄弟模块之间互相 import 单例或对方 index 里的接口，避免成环。
 */

/** 会话运行日志端口（core/sessionLog 单例实现） */
export interface SessionLogPort {
    record(tag: string, message: string): void;
    action(
        category: string,
        name: string,
        detail?: string,
        result?: 'ok' | 'fail',
    ): void;
}

/** 诊断打点端口（core/diagnostics 单例实现）的入参形状 */
export interface DiagnosticsPluginCallInput {
    plugin: string;
    method: string;
    durationMs: number;
    error?: unknown;
    httpStatus?: number;
    resultEmpty?: boolean;
    resultBadShape?: boolean;
}

export interface DiagnosticsResolveInput {
    vendor?: string;
    plugin?: string;
    ok: boolean;
    reason?: string;
    durationMs: number;
    title?: string;
}

/** 诊断打点端口（core/diagnostics 单例实现） */
export interface DiagnosticsPort {
    record(
        span: Record<string, unknown> & {
            layer: string;
            owner: string;
            stage: string;
            status: string;
            durationMs: number;
            plugin?: string;
            vendor?: string;
            method?: string;
            errorCode?: string;
            httpStatus?: number;
            detail?: string;
        },
    ): void;
    notePluginCall(input: DiagnosticsPluginCallInput): void;
    noteResolve(input: DiagnosticsResolveInput): void;
    isVendorUnhealthy(
        vendor: string,
        fails?: number,
        windowMs?: number,
    ): boolean;
}
