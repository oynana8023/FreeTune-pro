import { Dimensions } from 'react-native';

import rpx, { DESIGN_WIDTH, RPX_BASE_EDGE_MAX, refreshWindowSize } from './rpx';

jest.mock('react-native', () => ({
    Dimensions: {
        get: jest.fn(() => ({
            width: 360,
            height: 780,
            scale: 3,
            fontScale: 1,
        })),
        addEventListener: jest.fn(() => ({ remove: jest.fn() })),
    },
}));

const size = (width: number, height: number) =>
    ({ width, height, scale: 3, fontScale: 1 }) as any;

/**
 * rpx 缩放基准的不变量
 *
 * 锁的是「大屏整体放大一倍」这类事故：基准若跟着窗口短边一直涨，
 * 平板/折叠展开后正文、圆角、间距会一起膨胀，同一份设计稿在两种设备上
 * 变成两套视觉比例。这里固定住三条边界：手机不受影响、大屏封顶、旋转实时跟随。
 */
describe('rpx 缩放基准', () => {
    afterEach(() => {
        refreshWindowSize(size(360, 780));
    });

    it('手机竖屏：按短边等比缩放，不打折', () => {
        refreshWindowSize(size(360, 780));
        expect(rpx(DESIGN_WIDTH)).toBeCloseTo(360, 6);
        expect(rpx(28)).toBeCloseTo((28 / DESIGN_WIDTH) * 360, 6);
    });

    it('手机横屏：短边变高，尺寸随旋转立即跟随', () => {
        refreshWindowSize(size(780, 412));
        expect(rpx(DESIGN_WIDTH)).toBeCloseTo(412, 6);
    });

    it('平板/折叠展开：基准封顶，不再随短边无限放大', () => {
        refreshWindowSize(size(1280, 800));
        expect(rpx(DESIGN_WIDTH)).toBeCloseTo(RPX_BASE_EDGE_MAX, 6);
        // 封顶后正文 28rpx ≈ 19.4dp，而不是未封顶时的 29.9dp
        expect(rpx(28)).toBeLessThan(20);
    });

    it('维度订阅仍在：模块加载时注册过一次', () => {
        expect(Dimensions.addEventListener).toHaveBeenCalledWith(
            'change',
            expect.any(Function),
        );
    });
});
