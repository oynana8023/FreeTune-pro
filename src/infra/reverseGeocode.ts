/**
 * 反向地理编码端口：把定位坐标还原成城市名（天气横幅展示用）。
 *
 * 数据源：BigDataCloud reverse-geocode-client（免 key、免登录、开放接口）。
 * 分层口径：领域无关机制，只做坐标 → 地名；取不到地名时返回空串，由上层回退默认城市。
 * 失败/超时/空响应一律不抛错，避免拖垮天气横幅。
 */
import axios from 'axios';

/** 逆地理端点（免 key，localityLanguage=zh 取中文地名） */
const ENDPOINT = 'https://api.bigdatacloud.net/data/reverse-geocode-client';
/** 单次请求超时（前台） */
const TIMEOUT = 6000;

/**
 * 坐标 → 城市名。
 * 取值优先级：city（市）→ locality（区/县）→ principalSubdivision（省/直辖市）；
 * 任一为空/请求失败返回空串，上层据此回退默认城市名。
 */
export async function reverseGeocode(
    latitude: number,
    longitude: number,
): Promise<string> {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return '';
    try {
        const res = await axios.get(ENDPOINT, {
            params: {
                latitude,
                longitude,
                localityLanguage: 'zh',
            },
            timeout: TIMEOUT,
            validateStatus: () => true,
        });
        if (res.status !== 200) return '';
        const data = (res.data || {}) as {
            city?: string;
            locality?: string;
            principalSubdivision?: string;
        };
        const name =
            data.city || data.locality || data.principalSubdivision || '';
        return String(name).trim();
    } catch {
        return '';
    }
}
