/**
 * 面板浮层状态与事件（无组件实现依赖的叶子模块）。
 *
 * 状态 / 事件 / 函数从 usePanel 下沉：
 * - usePanel / base / 面板组件都只依赖本 store，不再互相 import；
 * - 面板名与组件映射的类型契约在 `./panelTypes`，本模块只做泛型约束，不感知具体面板集合。
 */
import { GlobalState } from '@ft/utils/stateMapper';
import { DeviceEventEmitter } from 'react-native';

import type { PanelInfo, PanelKey } from './panelTypes';

/** 浮层信息 store */
export const panelInfoStore = new GlobalState<PanelInfo>({
    name: null,
    payload: null,
});

/** 关闭当前面板：通知订阅者走退场动画，再清空 store */
export function hidePanel(): void {
    DeviceEventEmitter.emit('hidePanel');
}

/** 打开面板（name/payload 的具体类型由调用处传入，store 不感知面板集合） */
export function showPanel<K extends PanelKey, P>(
    name: K,
    payload?: P,
    onHide?: () => void,
): void {
    if (panelInfoStore.getValue().name) {
        DeviceEventEmitter.emit('hidePanel', () => {
            panelInfoStore.setValue({
                name,
                payload: payload ?? null,
            });
            onHide?.();
        });
    } else {
        panelInfoStore.setValue({
            name,
            payload: payload ?? null,
        });
    }
}
