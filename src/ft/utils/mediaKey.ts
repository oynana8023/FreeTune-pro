/**
 * 媒体资源唯一标识的纯函数（无状态、无 MMKV、无 React 依赖）
 *
 * 单独抽到叶子文件，避免被「键工具」与「附加属性存储」两个方向互相引用成环：
 * 上层（mediaUtils / mediaExtra / mediaCache）只允许从这里取键，
 * 本文件不反向依赖任何上层模块。
 */

/**
 * 获取媒体资源的唯一 key：`platform@id`
 * @param mediaItem 媒体资源
 */
export function getMediaUniqueKey(mediaItem: ICommon.IMediaBase) {
    return `${mediaItem.platform}@${mediaItem.id}`;
}

/**
 * 解析媒体资源的唯一 key
 * @param key 唯一 key
 * @returns 媒体资源
 */
export function parseMediaUniqueKey(key: string): ICommon.IMediaBase {
    try {
        const str = JSON.parse(key.trim());
        let platform, id;
        if (typeof str === 'string') {
            [platform, id] = str.split('@');
        } else {
            platform = str?.platform;
            id = str?.id;
        }
        if (!platform || !id) {
            throw new Error('mediakey不完整');
        }
        return {
            platform,
            id,
        };
    } catch (e: unknown) {
        throw e;
    }
}
