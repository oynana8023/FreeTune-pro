import { NativeModules, Platform } from "react-native";

import type { INativeModuleLike } from "@ft/types/nativeModule";

/**
 * 应用内更新：调起系统安装界面安装已下载的 APK（Android 专属能力）。
 *
 * iOS 工程未注册该原生模块，且 iOS 不允许侧载安装，因此在模块缺失时
 * 提供全 no-op 降级，调用方需先用 isAvailable() 判断能力是否存在。
 */
interface IApkInstaller extends INativeModuleLike {
    /** 是否已获得「安装未知应用」权限（Android 8+） */
    canInstallUnknownApps: () => Promise<boolean>;
    /** 跳转到系统「安装未知应用」设置页 */
    openInstallSettings: () => Promise<boolean>;
    /** 调起系统安装界面；apkPath 须为应用私有目录下的绝对路径 */
    installApk: (apkPath: string) => Promise<boolean>;
}

const NativeApkInstaller = NativeModules.ApkInstaller as
    | IApkInstaller
    | undefined;

const noopAsync = async () => undefined as never;
const noopBool = async () => false;

const fallback: IApkInstaller = {
    canInstallUnknownApps: noopBool,
    openInstallSettings: noopBool,
    installApk: noopAsync,
    addListener: () => {},
    removeListeners: () => {},
};

const installer = NativeApkInstaller ?? fallback;

/** 当前平台是否支持应用内直接安装（仅 Android 且原生模块已注册） */
export const isApkInstallAvailable =
    Platform.OS === "android" && !!NativeApkInstaller;

export const canInstallUnknownApps = (): Promise<boolean> =>
    installer.canInstallUnknownApps();

export const openInstallSettings = (): Promise<boolean> =>
    installer.openInstallSettings();

export const installApk = (apkPath: string): Promise<boolean> =>
    installer.installApk(apkPath);
