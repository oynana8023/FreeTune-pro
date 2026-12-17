/**
 * 轻量 KV 存储 → 上游 MMKV（同步，比 AsyncStorage 快且无需额外原生依赖）。
 * 对外保持异步签名，调用方无需改。
 */
import { errorLog } from '@ft/utils/log';

import { getOrCreateMMKV } from '@/infra/storage';

const store = getOrCreateMMKV('App.FreeTuneStorage');

export async function setStorage(key: string, value: unknown): Promise<void> {
    try {
        store.set(key, JSON.stringify(value));
    } catch (e) {
        errorLog(`存储失败${key}`, (e as Error)?.message);
    }
}

export async function getStorage<T = unknown>(key: string): Promise<T | null> {
    try {
        const raw = store.getString(key);
        return raw ? (JSON.parse(raw) as T) : null;
    } catch {
        return null;
    }
}

export async function getMultiStorage<T = unknown>(
    keys: string[],
): Promise<(T | null)[]> {
    return keys.map(key => {
        try {
            const raw = store.getString(key);
            return raw ? (JSON.parse(raw) as T) : null;
        } catch {
            return null;
        }
    });
}

export async function removeStorage(key: string): Promise<void> {
    store.remove(key);
}
