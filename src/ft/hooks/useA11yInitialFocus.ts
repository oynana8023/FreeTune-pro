import { useEffect } from 'react';
import { AccessibilityInfo, findNodeHandle } from 'react-native';

/**
 * 弹窗打开后把读屏焦点送到标题/首个可读节点。
 * 系统在 Window 切换时不会自动替我们移动焦点（RN 的 Modal 在 Android 上尤其明显），
 * 不送的话 TalkBack 仍停在原页面，用户会以为弹窗没出来。
 * 延迟取动画后的一帧，避免对正在做 scale/opacity 转场的节点设焦点。
 */
export function useA11yInitialFocus(
    ref: React.RefObject<unknown>,  // 文本 / 容器 / Animated 节点都行，findNodeHandle 只认实例
    enabled = true,
): void {
    useEffect(() => {
        if (!enabled) {
            return;
        }
        const timer = setTimeout(() => {
            const tag = findNodeHandle(ref.current as never);
            if (tag != null) {
                AccessibilityInfo.setAccessibilityFocus(tag);
            }
        }, 350);
        return () => clearTimeout(timer);
    }, [enabled, ref]);
}
