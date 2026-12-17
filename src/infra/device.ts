/** 设备 / 应用信息：包 react-native-device-info + RN Platform，供环境读（appVersion / os） */
import { Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';

/** 应用版本号（versionName / CFBundleShortVersionString） */
export const appVersion: string = DeviceInfo.getVersion();

/**
 * 插件兼容判定用的「引擎版本」。
 *
 * 插件源码里的 `appVersion` 声明的是**上游 MusicFree 的版本号**（社区插件普遍写 `>=0.5.0`、`>=0.6.0`），
 * 与本项目对外版本号（0.0.1，继承上游 v1.0.0 后重排）不是同一套编号。
 * 直接拿 0.0.1 去比较会让所有插件都被判「与当前 App 版本不兼容」。
 * 因此插件闸门只认这个常量：1.0.0 = 我们继承的 MusicFree 引擎/框架代际。
 * 对外版本号仍以 appVersion 为准，两者互不影响。
 */
export const pluginEngineVersion = '1.0.0';

/**
 * 构建号（versionCode / CFBundleVersion）
 * 错误报告靠它对上具体那次构建——source map 是逐次构建的产物，版本对不上会静默映射到错处
 */
export const buildNumber: string = DeviceInfo.getBuildNumber();

/** 运行平台 */
export const os: 'android' | 'ios' = Platform.OS === 'ios' ? 'ios' : 'android';

/**
 * 原生引擎是否支持 DASH（.mpd 切片流）。
 * iOS 引擎暂不支持 DASH：解析到 .mpd 候选时按平台能力跳过，避免开播即 E_UNSUPPORTED 后再陷类型纠正循环。
 */
export const supportsDash: boolean = os === 'android';

/** 系统版本（Android 版本号 / iOS 版本号）；仅用于诊断呈现 */
export const osVersion: string = DeviceInfo.getSystemVersion();

/** 设备型号；仅用于诊断呈现 */
export const deviceModel: string = DeviceInfo.getModel();
