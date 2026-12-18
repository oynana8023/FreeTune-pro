import axios from 'axios';

import { reverseGeocode } from './reverseGeocode';

jest.mock('axios');
const mockedGet = axios.get as jest.MockedFunction<typeof axios.get>;

describe('reverseGeocode', () => {
    beforeEach(() => {
        mockedGet.mockReset();
    });

    it('优先取 city（市）字段', async () => {
        mockedGet.mockResolvedValueOnce({
            status: 200,
            data: { city: '上海市', locality: '黃浦區' },
        } as never);
        await expect(reverseGeocode(31.23, 121.47)).resolves.toBe('上海市');
    });

    it('city 为空时回退 locality，再回退省份', async () => {
        mockedGet.mockResolvedValueOnce({
            status: 200,
            data: { city: '', locality: '黃浦區' },
        } as never);
        await expect(reverseGeocode(31.23, 121.47)).resolves.toBe('黃浦區');

        mockedGet.mockResolvedValueOnce({
            status: 200,
            data: { city: '', locality: '', principalSubdivision: '四川省' },
        } as never);
        await expect(reverseGeocode(30.57, 106.55)).resolves.toBe('四川省');
    });

    it('地名全空返回空串（上层回退默认城市）', async () => {
        mockedGet.mockResolvedValueOnce({ status: 200, data: {} } as never);
        await expect(reverseGeocode(31.23, 121.47)).resolves.toBe('');
    });

    it('非 200 状态返回空串', async () => {
        mockedGet.mockResolvedValueOnce({ status: 500, data: {} } as never);
        await expect(reverseGeocode(31.23, 121.47)).resolves.toBe('');
    });

    it('请求异常返回空串，不抛错', async () => {
        mockedGet.mockRejectedValueOnce(new Error('network'));
        await expect(reverseGeocode(31.23, 121.47)).resolves.toBe('');
    });

    it('坐标非法返回空串，不发请求', async () => {
        await expect(reverseGeocode(NaN, 121.47)).resolves.toBe('');
        expect(mockedGet).not.toHaveBeenCalled();
    });
});
