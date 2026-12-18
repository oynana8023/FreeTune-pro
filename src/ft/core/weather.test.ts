import { categorize } from './weather';

// 隔离原生链：categorize 是纯函数，测试不需要定位 / 逆地理 / 存储 / 网络
jest.mock('@/infra/geolocation', () => ({ getCurrentLocation: jest.fn() }));
jest.mock('@/infra/reverseGeocode', () => ({ reverseGeocode: jest.fn() }));
jest.mock('@/infra/storage', () => ({
    getObject: jest.fn(),
    getOrCreateMMKV: jest.fn(() => ({})),
    setObject: jest.fn(),
}));
jest.mock('axios', () => ({ get: jest.fn() }));

describe('weather.categorize', () => {
    it('温度优先：≥30 归炎热，≤5 归寒冷', () => {
        expect(categorize(1, 30)).toBe('hot');
        expect(categorize(1, 38)).toBe('hot');
        expect(categorize(1, 5)).toBe('cold');
        expect(categorize(1, -3)).toBe('cold');
    });

    it('雾：code 45 / 48', () => {
        expect(categorize(45, 15)).toBe('fog');
        expect(categorize(48, 15)).toBe('fog');
    });

    it('雪：code 71–77', () => {
        expect(categorize(71, 15)).toBe('snow');
        expect(categorize(75, 15)).toBe('snow');
        expect(categorize(77, 15)).toBe('snow');
    });

    it('雨：code 51–67', () => {
        expect(categorize(51, 15)).toBe('rain');
        expect(categorize(61, 15)).toBe('rain');
        expect(categorize(67, 15)).toBe('rain');
    });

    it('阴天：code 3；其余归晴朗', () => {
        expect(categorize(3, 15)).toBe('overcast');
        expect(categorize(1, 15)).toBe('sunny');
        expect(categorize(2, 15)).toBe('sunny');
    });
});
