/**
 * eventemitter3 的最小替代（仅本项目用到的 on/once/off/emit/removeAllListeners）。
 *
 * 事件表沿用旧项目的写法：值类型即监听器函数签名，
 * 例如 `{ [DownloaderEvent.DownloadTaskUpdate]: (task: IDownloadTaskInfo) => void }`。
 * 因此这里按「值类型 = 函数」来推导 emit 的参数列表，与 eventemitter3 行为一致。
 */
type Listener = (...args: unknown[]) => void;

type EmitArgs<T> = T extends (...args: infer A) => unknown ? A : [T];

export default class EventEmitter<Events extends Record<string, any>> {
    private listeners: Map<keyof Events, Set<Listener>> = new Map();

    on<K extends keyof Events>(event: K, fn: Events[K]): this {
        const set = this.listeners.get(event) ?? new Set<Listener>();
        set.add(fn as unknown as Listener);
        this.listeners.set(event, set);
        return this;
    }

    once<K extends keyof Events>(event: K, fn: Events[K]): this {
        const wrap = (...args: unknown[]) => {
            this.off(event, wrap as unknown as Events[K]);
            (fn as Listener)(...args);
        };
        return this.on(event, wrap as unknown as Events[K]);
    }

    off<K extends keyof Events>(event: K, fn?: Events[K]): this {
        if (!fn) {
            this.listeners.delete(event);
            return this;
        }
        this.listeners.get(event)?.delete(fn as unknown as Listener);
        return this;
    }

    emit<K extends keyof Events>(event: K, ...args: EmitArgs<Events[K]>): boolean {
        const set = this.listeners.get(event);
        if (!set || set.size === 0) return false;
        // 复制一份，避免监听器内部增删导致迭代异常
        for (const fn of Array.from(set)) {
            try {
                fn(...args);
            } catch {
                // 单个监听器异常不影响其余监听器
            }
        }
        return true;
    }

    removeAllListeners(event?: keyof Events): this {
        if (event === undefined) this.listeners.clear();
        else this.listeners.delete(event);
        return this;
    }

    listenerCount(event: keyof Events): number {
        return this.listeners.get(event)?.size ?? 0;
    }
}
