import { useEffect, useState } from "react";
import { NativeEventEmitter, NativeModules } from "react-native";

/**
 * iPhone Duo 铰链（Hinge）能力桥接
 * =================================
 *
 * 背景：iOS 27 为折叠屏引入了官方铰链 API
 *   - SwiftUI：`onHingeChange` 修饰符
 *   - UIKit：  `UIHingeInteraction`
 *   可拿到离散状态（closed / partiallyOpen / fullyOpen）与连续角度（angle）。
 *
 * 本模块是 JS 侧的封装层，职责是「拿到铰链信息」，不负责布局决策
 * （布局决策见 `@ft/hooks/useOrientation` 的 `useFoldableLayout`）。
 *
 * 【降级策略 · 重要】
 * 原生模块 `FTDuoModule` 需要手动加入 Xcode target 才会存在（见
 * `docs/NATIVE_HINGE_MODULE.md`）。在未集成、非 iPhone Duo 设备、
 * 或旧系统上，本模块所有能力都会安静失败：
 *   - `isHingeSupported()` 返回 false
 *   - `useHinge()` 永远返回 null
 * 因此调用方无需做额外的平台判断，也不会因为缺少原生实现而崩溃。
 */

export type HingeStatus = "closed" | "partiallyOpen" | "fullyOpen" | "unknown";

export interface HingeInfo {
    status: HingeStatus;
    /** 铰链角度（度）。0 = 完全合拢，180 = 完全展开 */
    angle: number;
}

interface IFTDuoModule {
    /** 当前设备/系统是否支持铰链信息 */
    isSupported: () => Promise<boolean>;
    /** 主动查询一次当前铰链状态；无铰链时返回 null */
    getHinge: () => Promise<HingeInfo | null>;
}

/** 原生事件名，需与 Swift 侧 `sendEvent(withName:)` 保持一致 */
const HINGE_EVENT = "FTDuoHingeChange";

const NativeDuo = NativeModules.FTDuoModule as IFTDuoModule | undefined;

/** 原生铰链能力是否可用（同步判断） */
export function isHingeSupported(): boolean {
    return !!NativeDuo;
}

let sharedEmitter: NativeEventEmitter | null = null;

function getEmitter(): NativeEventEmitter | null {
    if (!NativeDuo) {
        return null;
    }
    if (!sharedEmitter) {
        sharedEmitter = new NativeEventEmitter(
            NativeModules.FTDuoModule as any,
        );
    }
    return sharedEmitter;
}

/**
 * 订阅铰链变化（命令式，适合非组件场景，如启动时埋点或全局状态同步）。
 * @returns 取消订阅函数；原生能力不可用时返回一个空函数
 */
export function subscribeHinge(
    onChange: (hinge: HingeInfo | null) => void,
): () => void {
    const emitter = getEmitter();
    if (!emitter) {
        return () => undefined;
    }

    // RN 0.88 NativeEventEmitter 的泛型参数是 readonly Object[]，回调签名收窄但运行时无差异
    const subscription = emitter.addListener(HINGE_EVENT, onChange as (...args: readonly Object[]) => unknown);

    // 首帧补一次当前值，避免等待第一次物理开合才拿到状态
    NativeDuo?.getHinge()
        .then(onChange)
        .catch(() => undefined);

    return () => subscription.remove();
}

/**
 * 订阅当前铰链状态。
 *
 * - 非折叠设备 / 未集成原生模块 / 旧系统 → 恒为 null
 * - 折叠设备 → 随开合实时更新 `{ status, angle }`
 *
 * 注意：该 hook 只反映「硬件姿态」，不代表布局应当如何变化。
 * 布局请用 `useFoldableLayout()`（会结合尺寸类一起判断）。
 */
export function useHinge(): HingeInfo | null {
    const [hinge, setHinge] = useState<HingeInfo | null>(null);

    useEffect(() => {
        const unsubscribe = subscribeHinge(setHinge);
        return unsubscribe;
    }, []);

    return hinge;
}

export default {
    isHingeSupported,
    subscribeHinge,
    useHinge,
};
