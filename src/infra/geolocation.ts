/**
 * 定位端口：天气横幅取城市坐标用。
 *
 * 分层口径（与存储权限门面一致）：
 *  - 授权走 `react-native-permissions`（已装），COARSE 网络定位即可，不请求高精度 FINE；
 *  - 坐标获取走 `expo-location`（懒加载）；原生模块未安装 / 不可用时降级 unavailable，
 *    上层回退默认城市（重庆），不阻断天气展示。
 *
 * 拒权 / 永久拒绝 / 无定位能力都收敛为明确状态：上层据此决定是否用默认城市兜底。
 */
import { checkLocationAccess, requestLocationAccess } from '@/infra/permission';

/** 定位结果：坐标 + 授权/能力状态 */
export interface ResolvedLocation {
    latitude: number;
    longitude: number;
    /** granted=系统定位；denied=用户拒权；unavailable=无定位能力或模块未装 */
    consent: 'granted' | 'denied' | 'unavailable';
}

/** 默认兜底城市：重庆（与 weather.ts 的 DEFAULT_CITY 一致） */
const FALLBACK = { latitude: 30.57, longitude: 106.55 };

/**
 * 懒加载 expo-location。
 * 原生模块未随构建打入 / 不可用时抛错，由上层降级为 unavailable，不在此吞掉类型。
 */
function loadExpoLocation(): Record<string, unknown> {
    return require('expo-location');
}

/**
 * 取当前定位：先查授权，未授予则请求；授权后取坐标，失败 / 缺模块降级 unavailable。
 * 任何拒权与异常都不抛错，返回可展示的兜底坐标 + 明确状态。
 */
export async function getCurrentLocation(): Promise<ResolvedLocation> {
    let status = await checkLocationAccess();
    if (status !== 'granted') {
        status = await requestLocationAccess();
    }
    if (status !== 'granted') {
        return {
            latitude: FALLBACK.latitude,
            longitude: FALLBACK.longitude,
            consent: status === 'unavailable' ? 'unavailable' : 'denied',
        };
    }

    try {
        const Location = loadExpoLocation();
        const getCurrentPositionAsync = Location.getCurrentPositionAsync as (
            options?: Record<string, unknown>,
        ) => Promise<{
            coords: { latitude: number; longitude: number };
        }>;
        const accuracy =
            (Location.Accuracy as { Low?: number } | undefined)?.Low ?? 2;
        const pos = await getCurrentPositionAsync({ accuracy });
        return {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            consent: 'granted',
        };
    } catch {
        // 模块未装 / 定位服务不可用 / 取坐标失败：回退默认城市，不阻断天气
        return {
            latitude: FALLBACK.latitude,
            longitude: FALLBACK.longitude,
            consent: 'unavailable',
        };
    }
}
