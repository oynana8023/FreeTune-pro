import pathConst from "@ft/tokens/pathConst";
import { createMMKV, type MMKV } from "react-native-mmkv";

/**
 * MMKV 实例缓存
 *
 * react-native-mmkv v4 起不再支持 `new MMKV(...)`，改为 `createMMKV({ id, path })`；
 * 这里保留「同名只建一次」的旧语义，调用方无需关心版本差异。
 */
const _mmkvCache: Record<string, MMKV> = {};

// 调试/旧代码里会从 global 拿实例
(global as any).mmkv = _mmkvCache;

const getOrCreateMMKV = (dbName: string, cachePath = false): MMKV => {
    const cached = _mmkvCache[dbName];
    if (cached) {
        return cached;
    }

    const newStore = createMMKV({
        id: dbName,
        path: cachePath ? pathConst.mmkvCachePath : pathConst.mmkvPath,
    });

    _mmkvCache[dbName] = newStore;
    return newStore;
};

export default getOrCreateMMKV;
