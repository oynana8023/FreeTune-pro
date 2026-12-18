/**
 * 天气数据层（发现页横幅问候 + 天气 + 语录）
 *
 * 数据源：Open-Meteo（免 key、免登录、全球开放），按经纬度取当前天气。
 * 定位策略：
 *  - 授权后由 `expo-location` 取坐标；逆地理编码（BigDataCloud 免 key）回填城市名；
 *  - 拒权 / 无能力 / 缺模块 / 逆地理失败时回退默认城市（重庆）；
 *  - 定位端口在 `@/infra/geolocation`，逆地理端口在 `@/infra/reverseGeocode`。
 * 缓存：30 分钟内优先用缓存；远端失败回退上次缓存并标记 stale；再无缓存用默认城市兜底。
 */
import { trace } from '@ft/utils/log';
import axios from 'axios';

import { getCurrentLocation } from '@/infra/geolocation';
import { reverseGeocode } from '@/infra/reverseGeocode';
import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';

/** 天气类别（供问候/语录映射消费） */
export type WeatherCategory =
    | 'sunny'
    | 'overcast'
    | 'rain'
    | 'snow'
    | 'fog'
    | 'hot'
    | 'cold';

export interface WeatherNow {
    /** 当前温度（摄氏度） */
    temperature: number;
    /** Open-Meteo weather code */
    weatherCode: number;
    category: WeatherCategory;
    /** 城市名（授权定位后由逆地理回填；拒权/失败回退默认城市名） */
    cityName: string;
    /** 本次是否来自缓存兜底（远端失败） */
    stale: boolean;
    /** 坐标来源：location = 系统定位；default = 默认城市兜底 */
    source: 'location' | 'default';
    fetchedAt: number;
}

interface GeoLocation {
    latitude: number;
    longitude: number;
    consent: 'granted' | 'denied' | 'unavailable';
}

/** 拒权 / 无定位能力时的兜底城市：重庆 */
const DEFAULT_CITY = {
    name: '重庆',
    latitude: 30.57,
    longitude: 106.55,
};

/** 天气缓存有效期 30 分钟 */
const CACHE_TTL_MS = 30 * 60 * 1000;
const STORE_ID = 'music.Weather';
const CACHE_KEY = 'weather.now';

/**
 * 定位端口：先查/请求定位授权，授权后取坐标；拒权、无定位能力或模块未装时
 * 返回默认城市坐标 + unavailable/denied，上层据此走默认城市兜底。
 */
async function resolveLocation(): Promise<GeoLocation> {
    const loc = await getCurrentLocation();
    return {
        latitude: loc.latitude,
        longitude: loc.longitude,
        consent: loc.consent,
    };
}

/** 按 weather code + 温度归类天气类别（导出供单测覆盖边界） */
export function categorize(code: number, temperature: number): WeatherCategory {
    if (temperature >= 30) return 'hot';
    if (temperature <= 5) return 'cold';
    if (code === 45 || code === 48) return 'fog';
    if (code >= 71 && code <= 77) return 'snow';
    if (code >= 51 && code <= 67) return 'rain';
    if (code === 3) return 'overcast';
    return 'sunny';
}

interface RemoteWeather {
    temperature: number;
    weatherCode: number;
    category: WeatherCategory;
    fetchedAt: number;
}

/** 请求 Open-Meteo 当前天气 */
async function fetchRemote(
    latitude: number,
    longitude: number,
): Promise<RemoteWeather> {
    const res = await axios.get('https://api.open-meteo.com/v1/forecast', {
        params: {
            latitude,
            longitude,
            current: 'temperature_2m,weather_code',
            timezone: 'auto',
        },
        timeout: 6000,
    });
    const current = (res.data && res.data.current) || {};
    const temperature = Number(current.temperature_2m);
    const weatherCode = Number(current.weather_code ?? 0);
    return {
        temperature: Number.isFinite(temperature) ? temperature : 0,
        weatherCode,
        category: categorize(weatherCode, temperature),
        fetchedAt: Date.now(),
    };
}

/** 读取缓存；超过 TTL 视为失效返回 undefined */
function readCache(): WeatherNow | undefined {
    const mmkv = getOrCreateMMKV(STORE_ID, 'cache');
    const cached = getObject<WeatherNow>(mmkv, CACHE_KEY);
    if (!cached || !cached.fetchedAt) return undefined;
    if (Date.now() - cached.fetchedAt > CACHE_TTL_MS) return undefined;
    return cached;
}

/** 写入缓存 */
function writeCache(now: WeatherNow): void {
    const mmkv = getOrCreateMMKV(STORE_ID, 'cache');
    setObject(mmkv, CACHE_KEY, now);
}

/** 兜底天气：无缓存且远端失败时返回默认城市、标记 stale */
function fallbackWeather(source: WeatherNow['source']): WeatherNow {
    return {
        temperature: 0,
        weatherCode: 0,
        category: 'sunny',
        cityName: DEFAULT_CITY.name,
        stale: true,
        source,
        fetchedAt: 0,
    };
}

/**
 * 获取当前天气：远端优先，失败回退缓存，再兜底默认城市。
 * 不抛错：任何网络/解析异常都收敛为可展示的兜底结果。
 */
export async function getWeather(): Promise<WeatherNow> {
    const cached = readCache();
    const loc = await resolveLocation();

    // 授权定位后做逆地理回填城市名；拒权 / 无能力 / 逆地理失败都回退默认城市名
    const cityName =
        loc.consent === 'granted'
            ? (await reverseGeocode(loc.latitude, loc.longitude)) ||
              DEFAULT_CITY.name
            : DEFAULT_CITY.name;

    try {
        const remote = await fetchRemote(loc.latitude, loc.longitude);
        const now: WeatherNow = {
            ...remote,
            cityName,
            stale: false,
            source: loc.consent === 'granted' ? 'location' : 'default',
        };
        writeCache(now);
        return now;
    } catch (error) {
        trace('[weather] remote failed, fallback cache', error, 'error');
        if (cached) {
            return { ...cached, stale: true };
        }
        return fallbackWeather(
            loc.consent === 'granted' ? 'location' : 'default',
        );
    }
}
