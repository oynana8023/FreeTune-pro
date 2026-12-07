/**
 * 轻量持久化查询缓存（基于 MMKV，落在 cache 目录，可被系统清理）。
 *
 * 目的：解决「每次冷启动首页都要重新走网络、白屏等待」的体验问题。
 * 策略：stale-while-revalidate —— 命中缓存先秒出，仅在过期/强制时后台刷新。
 *
 * 轻量约束（App 主打轻量，绝不无限膨胀）：
 * - 条目数上限 MAX_ENTRIES、总体积上限 MAX_BYTES，超出后按时间从旧到新淘汰；
 * - 启动/写入时 opportunistic 清理，代价极低（ key 数量通常个位数）。
 */
import getOrCreateMMKV from "@ft/utils/getOrCreateMMKV";

const store = getOrCreateMMKV("App.QueryCache", true);

/**
 * 受保护的核心缓存 key 前缀：首页秒出依赖这三份数据。
 * 榜单封面这类派生缓存每个榜单一个 key、会累积很多，绝不能把核心缓存挤掉——
 * 否则启动首页就会变空。淘汰时一律跳过这些前缀。
 */
const PROTECTED_PREFIXES = [
    "discover.surpriseSongs.",
    "discover.recommendSheets.",
    "discover.topList.",
    // 注意：不含 discover.topListCover. —— 封面是派生数据，可优先淘汰
];
const isProtected = (key: string) =>
    PROTECTED_PREFIXES.some(prefix => key.startsWith(prefix));

/** 缓存条目数上限（受保护的核心 key 不计入淘汰，封面等派生缓存可宽松些） */
const MAX_ENTRIES = 60;
/** 缓存总体积上限（约 1.5 MB，远端歌单/榜单元数据文本量很小） */
const MAX_BYTES = 1.5 * 1024 * 1024;
/** trim 节流间隔：避免高频写入时反复 getAllKeys */
const TRIM_INTERVAL = 30 * 1000;
let lastTrimTs = 0;

export interface ICacheEnvelope<T> {
    data: T;
    ts: number;
}

/** 读取带时间戳的缓存信封；无缓存/损坏返回 null */
export function readEnvelope<T>(key: string): ICacheEnvelope<T> | null {
    try {
        const raw = store.getString(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as ICacheEnvelope<T>;
        if (!parsed || typeof parsed.ts !== "number" || !("data" in parsed)) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

/** 只要数据，不判断新鲜度 */
export function readCache<T>(key: string): T | null {
    return readEnvelope<T>(key)?.data ?? null;
}

/** 缓存是否仍然新鲜 */
export function isFresh(ts: number | undefined | null, ttl: number): boolean {
    if (!ts) return false;
    return Date.now() - ts < ttl;
}

/** 写缓存（自动打时间戳），并在必要时淘汰旧缓存 */
export function writeCache<T>(key: string, data: T): void {
    try {
        store.set(
            key,
            JSON.stringify({ data, ts: Date.now() } as ICacheEnvelope<T>),
        );
        trimCache(false, key);
    } catch {
        // 缓存写入失败不影响主流程
    }
}

/** 删除单条缓存 */
export function removeCache(key: string): void {
    try {
        store.remove(key);
    } catch {
        // ignore
    }
}

/**
 * 清理缓存，控制数量与体积。
 * @param force 忽略节流，立即执行（启动时建议 force=true）
 * @param protectKey 需要保护不被淘汰的 key（通常刚写入的那个）
 */
export function trimCache(force = false, protectKey?: string): void {
    const now = Date.now();
    if (!force && now - lastTrimTs < TRIM_INTERVAL) {
        return;
    }
    lastTrimTs = now;
    try {
        const keys = store.getAllKeys();
        if (keys.length <= MAX_ENTRIES) {
            // 数量没超，再粗略核一下体积；仍超限才逐条统计
            let total = 0;
            for (const key of keys) {
                total += (store.getString(key)?.length ?? 0) * 2;
            }
            if (total <= MAX_BYTES) return;
        }

        // 收集 {key, ts, size} 作为「可淘汰候选」。
        // 受保护的核心 key 与本次 protectKey 都不进候选池 —— 永远不会被淘汰。
        const candidates: { key: string; ts: number; size: number }[] = [];
        let protectedCount = 0;
        for (const key of keys) {
            if (key === protectKey || isProtected(key)) {
                protectedCount += 1;
                continue;
            }
            const raw = store.getString(key);
            if (!raw) continue;
            let ts = 0;
            try {
                const parsed = JSON.parse(raw);
                if (typeof parsed?.ts === "number") ts = parsed.ts;
                else {
                    store.remove(key);
                    continue;
                }
            } catch {
                store.remove(key);
                continue;
            }
            candidates.push({ key, ts, size: raw.length * 2 });
        }

        // 受保护的核心 key 不计入数量上限，只让派生缓存受 MAX_ENTRIES 约束
        const candidateLimit = Math.max(0, MAX_ENTRIES - protectedCount);

        // 最旧优先淘汰
        candidates.sort((a, b) => a.ts - b.ts);
        let keptCount = candidates.length;
        let keptBytes = candidates.reduce((sum, e) => sum + e.size, 0);
        for (const entry of candidates) {
            if (keptCount <= candidateLimit && keptBytes <= MAX_BYTES) break;
            store.remove(entry.key);
            keptCount -= 1;
            keptBytes -= entry.size;
        }
    } catch {
        // 清理失败不影响主流程
    }
}

/** 常用有效期 */
export const CACHE_TTL = {
    /** 每日惊喜 / Banner：一天 */
    DAILY: 24 * 60 * 60 * 1000,
    /** 推荐歌单 / 排行榜：6 小时 */
    DISCOVER: 6 * 60 * 60 * 1000,
    /** 榜单详情：6 小时 */
    TOP_LIST: 6 * 60 * 60 * 1000,
};
