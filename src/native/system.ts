/**
 * System 原生桥适配层：包裹裸 codegen spec（`./specs/NativeSystem`）。
 * 纯桥、React-free——只做透传，不在此改语义。
 * 正式代码一律从 `@/native/system` 用系统桥，禁直接 import `./specs`。
 */
import Native from './specs/NativeSystem';

// DTO / 契约直接 re-export（不重定义，避免第二真相源）
export type { StorageVolumeInfo, Spec } from './specs/NativeSystem';
import type { StorageVolumeInfo } from './specs/NativeSystem';

/** 硬退出：停前台 Service + finishAndRemoveTask + killProcess（iOS no-op） */
export function exitApp(): void {
    Native.exitApp();
}

/** 是否已在电池优化白名单（Android < M 恒 true；iOS true） */
export function isIgnoringBatteryOptimizations(): Promise<boolean> {
    return Native.isIgnoringBatteryOptimizations();
}

/** 直达本应用「忽略电池优化」请求页（Android < M / iOS no-op） */
export function requestIgnoreBatteryOptimizations(): Promise<void> {
    return Native.requestIgnoreBatteryOptimizations();
}

/** 是否已授予全文件访问（Android R+ 判 MANAGE_EXTERNAL_STORAGE，< R 判读写权限；iOS true） */
export function isAllFilesAccessGranted(): Promise<boolean> {
    return Native.isAllFilesAccessGranted();
}

/** 直达本应用「全文件访问」设置页（iOS no-op） */
export function requestAllFilesAccess(): void {
    Native.requestAllFilesAccess();
}

/** 枚举外部存储卷（内置 + SD 卡等）；无卷或非 Android 回空数组 */
export function getStorageVolumes(): Promise<StorageVolumeInfo[]> {
    return Native.getStorageVolumes();
}

/** 是否已授予「显示在其他应用上层」权限（Android < M / iOS 恒 true） */
export function canDrawOverlays(): Promise<boolean> {
    return Native.canDrawOverlays();
}

/** 打开「显示在其他应用上层」设置页（Android < M / iOS no-op） */
export function openOverlaySettings(): void {
    Native.openOverlaySettings();
}

/** 沉浸式系统栏：true 藏状态栏与导航栏；false 恢复常驻显示（iOS no-op） */
export function setImmersiveSystemBars(enabled: boolean): void {
    Native.setImmersiveSystemBars(enabled);
}

/** 屏幕方向：landscape 横屏 / portrait 竖屏 / auto 恢复系统自动（iOS no-op） */
export function setScreenOrientation(mode: string): void {
    Native.setScreenOrientation(mode);
}

/** 只改本应用窗口亮度，退出页面传 -1 还原跟随系统（iOS no-op） */
export function setScreenBrightness(value: number): void {
    Native.setScreenBrightness(value);
}

/** 应用级通知总开关（用户关掉「允许通知」时为 false）；Android < 24 恒 true */
export function areNotificationsEnabled(): Promise<boolean> {
    return Native.areNotificationsEnabled();
}

/** 播放控制通知渠道是否可用（渠道 importance 被设为 NONE 时为 false）；Android < 26 恒 true */
export function isPlaybackChannelEnabled(): Promise<boolean> {
    return Native.isPlaybackChannelEnabled();
}

/**
 * 轻触反馈：走系统 View 的 performHapticFeedback（iOS no-op）
 * kind: "tap" 轻点 / "success" 完成 / "warn" 警示
 */
export function haptic(kind: string): void {
    Native.haptic(kind);
}
