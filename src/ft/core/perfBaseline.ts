/**
 * 性能基线（R5）
 *
 * 只做「量」不做「优化」：没有数字的优化全是猜。
 * - 首屏：App 入口 → 首页首次挂载（用户能看见内容的那一刻）
 * - 切歌：建槽 → 原生第一次真正出声，由 slots 侧记 span（player.firstAudio）
 * 全部走 diagnostics，故脱离页面也留得住；这里只负责打点和汇总。
 */
import { diagnostics } from '@/core/diagnostics';

/** JS 侧最早的可用时刻。放在模块求值期，早于任何 await */
const BOOT_AT = Date.now();

let bootLogged = false;
let homeLogged = false;
/** 详情页挂载时刻：「进歌单到首图」的分母 */
let sheetOpenedAt: number | null = null;

/** bootstrap 第一行调用：把「JS 起来了」这一时刻钉死 */
export function markBoot(): void {
    if (bootLogged) return;
    bootLogged = true;
}

/**
 * 启动分段：从 BOOT_AT 起算、每个阶段只记一次。
 * 1712ms 这种总量数字只会告诉人「慢」，分段才告诉人「慢在哪一步」——装配 / 主题 / 语言 / 插件装载。
 */
const stagedOnce = new Set<string>();

export function markStage(stage: string): void {
    if (stagedOnce.has(stage)) return;
    stagedOnce.add(stage);
    diagnostics.record({
        layer: 'L4',
        owner: 'app',
        stage,
        status: 'ok',
        durationMs: Date.now() - BOOT_AT,
        attempts: 1,
    });
}

/** 首页首次挂载调用：只记一次，重复挂载（返回首页）不污染基线 */
export function markHomeReady(): void {
    if (homeLogged) return;
    homeLogged = true;
    const ms = Date.now() - BOOT_AT;
    diagnostics.record({
        layer: 'L4',
        owner: 'app',
        stage: 'app.firstFrame',
        status: 'ok',
        durationMs: ms,
        attempts: 1,
    });
}

/** 详情页（歌单/专辑/榜单）挂载时调用：只认第一次，避免同一页重复挂载把分母冲掉 */
export function markSheetOpen(): void {
    if (sheetOpenedAt !== null) return;
    sheetOpenedAt = Date.now();
}

/** 详情页封面首帧出来时调用：记成 span，退出重进也能在诊断里看到 */
export function markSheetFirstImage(): void {
    if (sheetOpenedAt === null) return;
    const ms = Date.now() - sheetOpenedAt;
    sheetOpenedAt = null;
    diagnostics.record({
        layer: 'L4',
        owner: 'app',
        stage: 'sheet.firstImage',
        status: 'ok',
        durationMs: ms,
        attempts: 1,
    });
}

function percentile(list: number[], p: number): number | null {
    if (!list.length) return null;
    const sorted = [...list].sort((a, b) => a - b);
    const idx = Math.min(
        sorted.length - 1,
        Math.floor((p / 100) * sorted.length),
    );
    return sorted[idx]!;
}

export interface PerfBaseline {
    /** 本次启动到首页可用的毫秒数；还没到首页时为 null */
    bootMs: number | null;
    /** 近期切歌出声的样本数 / p50 / p95 */
    audioSamples: number;
    audioP50: number | null;
    audioP95: number | null;
    /** 最近一次「进详情页到首图」的毫秒数 */
    sheetMs: number | null;
}

/** 汇总当前的基线数字：本次会话 span + 上次运行归档，样本少时也能看出趋势 */
export function perfBaseline(): PerfBaseline {
    const spans = [
        ...diagnostics.getRecentSpans(300),
        ...diagnostics.getArchivedSpans(),
    ];
    const boot = spans.filter(s => s.stage === 'app.firstFrame').at(-1);
    const audio = spans
        .filter(s => s.stage === 'player.firstAudio' && s.durationMs >= 0)
        .map(s => s.durationMs);
    const sheet = spans.filter(s => s.stage === 'sheet.firstImage').at(-1);
    return {
        bootMs: boot ? boot.durationMs : null,
        audioSamples: audio.length,
        audioP50: percentile(audio, 50),
        audioP95: percentile(audio, 95),
        sheetMs: sheet ? sheet.durationMs : null,
    };
}
