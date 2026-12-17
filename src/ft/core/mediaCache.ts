import { exists, unlink } from '@dr.pogodin/react-native-fs';
import { addFileScheme } from '@ft/utils/fileUtils';
import getOrCreateMMKV from '@ft/utils/getOrCreateMMKV';
import { safeParse } from '@ft/utils/jsonUtil';
import { getMediaUniqueKey } from '@ft/utils/mediaKey';

// Internal Method
const mediaCacheStore = getOrCreateMMKV('cache.MediaCache', true);

// 最多缓存800条数据
const maxCacheCount = 800;

/** 获取meta信息 */
const getMediaCache = (mediaItem: ICommon.IMediaBase) => {
    if (mediaItem.platform && mediaItem.id) {
        const cacheMediaItem = mediaCacheStore.getString(
            getMediaUniqueKey(mediaItem),
        );
        return cacheMediaItem
            ? safeParse<ICommon.IMediaBase>(cacheMediaItem)
            : null;
    }

    return null;
};

/** 设置meta信息 */
const setMediaCache = (mediaItem: ICommon.IMediaBase) => {
    if (mediaItem.platform && mediaItem.id) {
        const allKeys: string[] = mediaCacheStore.getAllKeys();
        if (allKeys.length >= maxCacheCount) {
            // 按写入时间淘汰最旧的一半（近似 LRU），避免随机删除刚用过的缓存
            const entries = allKeys.map((key: string) => {
                const raw = mediaCacheStore.getString(key);
                const parsed = raw
                    ? safeParse<ICommon.IMediaBase & { __cachedAt?: number }>(
                          raw,
                      )
                    : null;
                return { key, cachedAt: parsed?.__cachedAt ?? 0 };
            });
            entries.sort(
                (a: { cachedAt: number }, b: { cachedAt: number }) =>
                    a.cachedAt - b.cachedAt,
            );
            for (let i = 0; i < maxCacheCount / 2; ++i) {
                const { key } = entries[i] ?? {};
                if (!key) {
                    break;
                }
                const rawCacheMedia = mediaCacheStore.getString(key);
                const cacheData = rawCacheMedia
                    ? safeParse(rawCacheMedia)
                    : null;
                clearLocalCaches(cacheData);
                mediaCacheStore.remove(key);
            }
        }

        mediaCacheStore.set(
            getMediaUniqueKey(mediaItem),
            JSON.stringify({ ...mediaItem, __cachedAt: Date.now() }),
        );
        return true;
    }

    return false;
};

async function clearLocalCaches(cacheData: IMusic.IMusicItemCache) {
    if (cacheData.$localLyric) {
        await checkPathAndRemove(cacheData.$localLyric.rawLrc);
        await checkPathAndRemove(cacheData.$localLyric.translation);
    }
}

async function checkPathAndRemove(filePath?: string) {
    if (!filePath) {
        return;
    }
    filePath = addFileScheme(filePath);
    if (await exists(filePath)) {
        unlink(filePath);
    }
}

/** 移除缓存信息 */
const removeMediaCache = (mediaItem: ICommon.IMediaBase) => {
    if (mediaItem.platform && mediaItem.id) {
        mediaCacheStore.remove(getMediaUniqueKey(mediaItem));
    }

    return false;
};

const MediaCache = {
    getMediaCache,
    setMediaCache,
    removeMediaCache,
};

export default MediaCache;
