/**
 * 源可用性记忆（R8.3 降级策略）
 *
 * 【要解决的问题】某个平台的某一项能力挂了（返回空列表 / 报错），用户只能点进去
 * 看到一片空白才知道。这里把「刚试过、结果是空」记下来，让入口提前写成「该源暂不可用」。
 *
 * 【为什么只记内存不落盘】这是当次运行内的可见性，不是长期结论：源可能十分钟后就恢复。
 * 落盘就会把「昨天挂了」当成「今天也挂」，反而误导。
 *
 * 【为什么不做自动重试】重试属于取源层的事（已有 perLevel 超时与回落）。入口层
 * 只需要不撒谎：失败了就说失败，别把空列表当成功展示。
 */

export type VendorAbilityProbe = 'search' | 'rank' | 'album' | 'sheet' | 'mv';

export interface IProbeResult {
    /** 这次探测是否拿到数据 */
    ok: boolean;
    /** 拿到的条数（ok 但为 0 也算不可用） */
    count?: number;
    /** 出错时的原因，仅用于提示文案 */
    reason?: string;
}

interface IProbeEntry extends IProbeResult {
    vendor: string;
    ability: VendorAbilityProbe;
    at: number;
}

/** 结论保鲜期：超过这个时间就当没试过，允许用户再点一次 */
const STALE_MS = 10 * 60 * 1000;

const entries = new Map<string, IProbeEntry>();
const listeners = new Set<() => void>();

function keyOf(vendor: string, ability: VendorAbilityProbe): string {
    return `${vendor}:${ability}`;
}

function notify() {
    listeners.forEach(fn => {
        try {
            fn();
        } catch {
            // 订阅方自己抛错不该影响别人刷新
        }
    });
}

/** 记录一次探测结果 */
export function recordProbe(vendor: string, ability: VendorAbilityProbe, result: IProbeResult): void {
    if (!vendor) return;
    entries.set(keyOf(vendor, ability), {
        ...result,
        vendor,
        ability,
        at: Date.now(),
    });
    notify();
}

/** 清掉某个结论（用户手动重试、或成功拿到数据时调用） */
export function clearProbe(vendor: string, ability: VendorAbilityProbe): void {
    if (entries.delete(keyOf(vendor, ability))) notify();
}

/** 该源这项能力是否「刚试过且不可用」；没试过 / 已过期一律返回 null（按可用处理） */
export function probeFailure(
    vendor: string,
    ability: VendorAbilityProbe,
): IProbeEntry | null {
    const hit = entries.get(keyOf(vendor, ability));
    if (!hit) return null;
    if (Date.now() - hit.at > STALE_MS) return null;
    if (hit.ok && (hit.count ?? 0) > 0) return null;
    return hit;
}

export function subscribeProbe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** 仅测试用：重置全部状态 */
export function __resetProbes(): void {
    entries.clear();
}
