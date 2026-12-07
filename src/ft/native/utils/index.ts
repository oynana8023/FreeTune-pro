import { NativeModules } from "react-native";

import type { INativeModuleLike } from "@ft/types/nativeModule";

interface INativeUtils extends INativeModuleLike {
    exitApp: () => void;
    checkStoragePermission: () => Promise<boolean>;
    requestStoragePermission: () => void;
    getWindowDimensions: () => { width: number, height: number }; // Fix bug: https://github.com/facebook/react-native/issues/47080
    /** 探测当前窗口支持的刷新率（Hz），升序去重 */
    getSupportedRefreshRates: () => Promise<number[]>;
    /** 请求最高刷新率（Android 15+ 默认锁 60Hz，需显式解锁高刷） */
    requestHighFrameRate: () => void;
}

const NativeUtils = NativeModules.NativeUtils;

export default NativeUtils as INativeUtils;
