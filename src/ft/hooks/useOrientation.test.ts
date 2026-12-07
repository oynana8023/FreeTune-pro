import { breakpoints } from '@/design/tokens/breakpoints';

import { resolveBreakpoint } from './useOrientation';

/**
 * 断点唯一源的不变量
 *
 * 这几个断言看着琐碎，锁的是一类真实事故：阈值在三个文件里各写一份，
 * 改一处忘两处，于是 600~720 区间出现「页面按宽屏限宽、侧栏却没出现」。
 * 想调阈值只能改 @/design/tokens/breakpoints，这里会立刻告诉你影响面。
 */
describe('响应式阈值', () => {
    it('宽度档边界只在 breakpoints 里定义', () => {
        expect(breakpoints.compactMax).toBe(600);
        expect(breakpoints.mediumMax).toBe(840);
        expect(resolveBreakpoint(breakpoints.compactMax - 1)).toBe('compact');
        expect(resolveBreakpoint(breakpoints.compactMax)).toBe('medium');
        expect(resolveBreakpoint(breakpoints.mediumMax - 1)).toBe('medium');
        expect(resolveBreakpoint(breakpoints.mediumMax)).toBe('expanded');
    });

    it('桌面式外壳阈值高于紧凑档，不会在手机竖屏误开侧栏', () => {
        expect(breakpoints.desktopShellMinWidth).toBeGreaterThan(
            breakpoints.compactMax,
        );
        expect(resolveBreakpoint(breakpoints.desktopShellMinWidth)).toBe(
            'medium',
        );
    });

    it('矮窗阈值与宽度判据互相独立：手机横屏宽度够、但高度不够', () => {
        // 780 × 360 的典型手机横屏
        expect(resolveBreakpoint(780)).toBe('medium');
        expect(breakpoints.compactHeight > 360).toBe(true);
    });
});
