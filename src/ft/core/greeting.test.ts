import { getGreeting, slotOf, GREETING_KEY } from './greeting';

import type { WeatherCategory, WeatherNow } from './weather';

describe('greeting', () => {
    it('时段槽位按本地小时归五档', () => {
        expect(slotOf(0)).toBe('late');
        expect(slotOf(5)).toBe('late');
        expect(slotOf(6)).toBe('morning');
        expect(slotOf(10)).toBe('morning');
        expect(slotOf(11)).toBe('noon');
        expect(slotOf(13)).toBe('noon');
        expect(slotOf(14)).toBe('afternoon');
        expect(slotOf(17)).toBe('afternoon');
        expect(slotOf(18)).toBe('evening');
        expect(slotOf(23)).toBe('evening');
    });

    it('问候 key 始终落在五档映射内', () => {
        const result = getGreeting();
        expect(GREETING_KEY[result.slot]).toBe(result.greetingKey);
    });

    it('缺天气时按阴天类别兜底，不抛错', () => {
        const result = getGreeting();
        expect(result.category).toBe('overcast');
        expect(result.quote).toBeTruthy();
    });

    it('同一天气类别当天语录稳定不跳变', () => {
        const weather: WeatherNow = {
            temperature: 20,
            weatherCode: 1,
            category: 'sunny' as WeatherCategory,
            cityName: '重庆',
            stale: false,
            source: 'default',
            fetchedAt: Date.now(),
        };
        expect(getGreeting(weather).quote).toBe(getGreeting(weather).quote);
    });
});
