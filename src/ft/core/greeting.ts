/**
 * 问候 + 语录匹配层
 *
 * 匹配机制：本地时段槽位 × 天气类别 → 问候语 key + 一条语录。
 *  - 问候语沿用现有 i18n 五档键（nav.greeting.*），由页面 `t()` 取文案；
 *  - 语录一期内置中文池，按「日期 + 类别」稳定抽取，同一天同一条，避免刷新跳动；
 *  - 天气类别来自 `core/weather` 的 WeatherNow。
 */
import type { WeatherCategory, WeatherNow } from './weather';
import type { ILanguageData } from '@ft/types/core/i18n';

/** 时段槽位（沿用现有五档问候） */
export type GreetingSlot =
    | 'late'
    | 'morning'
    | 'noon'
    | 'afternoon'
    | 'evening';

/** 时段 → i18n 问候语 key */
export const GREETING_KEY: Record<GreetingSlot, keyof ILanguageData> = {
    late: 'nav.greeting.late',
    morning: 'nav.greeting.morning',
    noon: 'nav.greeting.noon',
    afternoon: 'nav.greeting.afternoon',
    evening: 'nav.greeting.evening',
};

/** 按本地小时归时段槽位 */
export function slotOf(hour: number): GreetingSlot {
    if (hour < 6) return 'late';
    if (hour < 11) return 'morning';
    if (hour < 14) return 'noon';
    if (hour < 18) return 'afternoon';
    return 'evening';
}

/** 语录池：按天气类别分组，一期中文内置 */
const QUOTES: Record<WeatherCategory, string[]> = {
    sunny: [
        '今天阳光正好，适合听点轻快的',
        '天气晴朗，歌声也跟着亮起来',
        '好天气，配一首喜欢的歌出门吧',
    ],
    overcast: [
        '阴天也有适合慢下来的歌',
        '光线柔和，适合沉静地听一张专辑',
        '多云的午后，让旋律陪你发会儿呆',
    ],
    rain: [
        '雨天配一首老歌，刚刚好',
        '窗外落雨，听点温柔的曲子',
        '雨声里，适合循环一张熟悉的歌单',
    ],
    snow: [
        '落雪天，听点暖的',
        '天冷落雪，歌声也需要一点温度',
        '白雪纷飞，配一首安静的歌',
    ],
    fog: [
        '薄雾朦胧，适合沉静的旋律',
        '雾气漫上来，听点舒缓的曲子',
        '视线柔和，让音乐带你慢下来',
    ],
    hot: [
        '天热，来首清爽的降降温',
        '气温偏高，听点轻快凉快的歌',
        '燥热的午后，需要一首清凉的旋律',
    ],
    cold: [
        '天冷，听点温暖的曲子',
        '寒意上来，歌声里多一点暖意',
        '降温了，用一首暖歌裹住自己',
    ],
};

/** 当日日期种子：同一天稳定取同一条语录 */
function daySeed(): number {
    const d = new Date();
    return d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate();
}

/** 按类别 + 日期稳定抽一条语录 */
function pickQuote(category: WeatherCategory): string {
    const pool = QUOTES[category] ?? QUOTES.overcast;
    const index = daySeed() % pool.length;
    return pool[index] ?? pool[0] ?? '';
}

export interface GreetingResult {
    slot: GreetingSlot;
    /** i18n 问候语 key，页面用 `t(greetingKey)` 取文案 */
    greetingKey: keyof ILanguageData;
    /** 当天语录（一期中文内置） */
    quote: string;
    category: WeatherCategory;
}

/**
 * 计算问候结果。
 * @param weather 天气结果；缺省时按阴天类别兜底，问候语仍按时段出
 */
export function getGreeting(weather?: WeatherNow): GreetingResult {
    const slot = slotOf(new Date().getHours());
    const category: WeatherCategory = weather?.category ?? 'overcast';
    return {
        slot,
        greetingKey: GREETING_KEY[slot],
        quote: pickQuote(category),
        category,
    };
}
