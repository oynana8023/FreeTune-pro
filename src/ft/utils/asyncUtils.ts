/**
 * 异步工具：超时保护 + 并发上限
 *
 * 背景：音源插件的请求底层可能 hang 住（个别插件用自有网络库、不遵守 axios 超时），
 * 若不设防，一次下拉刷新里某个请求永不 settle，就会导致：
 *   - 刷新完成信号永远不到 → 转圈停不下来；
 *   - 大量并发请求同时返回、集中 JSON.parse + setState → JS 线程被打满、界面卡住。
 *
 * 这里提供纯前端兜底：超时后按 fallback 返回，让逻辑继续往下走；并限制并发峰值。
 */

/**
 * 给任意 Promise 加超时保护。
 * 到点后若原 Promise 还没 settle，则 resolve(fallback)，保证调用方一定能继续。
 * 原 Promise 后续 settle 会被忽略，不会产生重复副作用。
 */
export function withTimeout<T>(
    promise: Promise<T>,
    ms: number,
    fallback: T,
): Promise<T> {
    return new Promise<T>(resolve => {
        let done = false;
        const timer = setTimeout(() => {
            if (!done) {
                done = true;
                resolve(fallback);
            }
        }, ms);
        promise.then(
            value => {
                if (!done) {
                    done = true;
                    clearTimeout(timer);
                    resolve(value);
                }
            },
            () => {
                if (!done) {
                    done = true;
                    clearTimeout(timer);
                    resolve(fallback);
                }
            },
        );
    });
}

/**
 * 后台续跑的超时包装（stale-while-revalidate 的关键）。
 *
 * 与 withTimeout 的区别：
 * - withTimeout：超时后返回 fallback，调用方拿到的就是这个 fallback（请求结果被丢弃）；
 * - withTimeoutKeepFetching：超时后**立即**用 fallback 让前台转圈结束、界面恢复可交互，
 *   但原始请求并没有被取消，它继续在后台慢慢跑；跑完后通过 onSettled 把结果落盘到缓存，
 *   下次打开/进入页面即可秒出新数据。
 *
 * 这样「前台不等待、后台不中断」，既流畅又能最终拿到新内容。
 */
export function withTimeoutKeepFetching<T>(
    promise: Promise<T>,
    ms: number,
    fallback: T,
    onSettled: (result: T) => void,
): Promise<T> {
    return new Promise<T>(resolve => {
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            resolve(fallback); // 前台立即继续，不再转圈
        }, ms);

        promise.then(
            value => {
                if (!timedOut) {
                    clearTimeout(timer);
                    resolve(value);
                }
                // 无论是否超时，结果都在后台落地（超时分支里此时前台早已继续）
                try {
                    onSettled(value);
                } catch { }
            },
            () => {
                if (!timedOut) {
                    clearTimeout(timer);
                    resolve(fallback);
                }
                // 失败不写缓存，保留旧数据
            },
        );
    });
}

/**
 * 带并发上限的 map。
 * 用于把「一次刷新发起几十个插件请求」压到可控峰值，避免 JS 线程被瞬时打满。
 */
export async function mapWithConcurrency<T, R>(
    items: T[],
    limit: number,
    mapper: (item: T, index: number) => Promise<R> | R,
): Promise<R[]> {
    if (!items.length) {
        return [];
    }
    const results = new Array<R>(items.length);
    let cursor = 0;
    const workerCount = Math.min(Math.max(1, limit), items.length);
    const workers = new Array(workerCount).fill(0).map(async () => {
        while (true) {
            const index = cursor++;
            if (index >= items.length) {
                return;
            }
            const item = items[index];
            if (item === undefined) continue;
            results[index] = await mapper(item, index);
        }
    });
    await Promise.all(workers);
    return results;
}
