import { AccessibilityInfo } from 'react-native';

/**
 * 全局「减弱动态效果」开关的单一来源。
 * 有些动画时长写在模块级 const 里（AppBar / 面板 / 弹窗），组件里拿不到实时状态，
 * 这里用模块级变量接系统广播，供这些常量在取值时按 0 处理。
 * 首帧可能读到默认 false（异步查询还没回来），随后由 change 事件纠正。
 */
let reduceMotion = false;

AccessibilityInfo.isReduceMotionEnabled()
    .then(value => {
        reduceMotion = value;
    })
    .catch(() => {
        // 查询失败保持 false：动画可用优先，不因无障碍查询异常丢掉转场
    });

AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
    reduceMotion = value;
});

/** 动画时长按无障碍偏好收敛：开「减弱动态效果」时返回 0（瞬时完成，不做位移/缩放） */
export function motionDuration(ms: number): number {
    return reduceMotion ? 0 : ms;
}
