/**
 * RN 0.88 起 `NativeModule` 类型不再从 'react-native' 公开导出（收进内部化路径）。
 * 我们的原生模块声明只需要它的两个生命周期方法，这里给一个最小等价接口，
 * 避免依赖 RN 内部路径。
 */
export interface INativeModuleLike {
    addListener?: (eventName: string) => void;
    removeListeners?: (count: number) => void;
}
