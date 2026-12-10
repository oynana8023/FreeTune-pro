import { Platform, Vibration } from "react-native";

import NativeSystem from "@/native/specs/NativeSystem";

/**
 * 轻触反馈（haptics）。
 *
 * 为什么不引第三方库：
 * 1. expo-haptics 依赖 expo-modules-core，本项目是 bare RN，为了一个
 *    震动要拉进整套 expo 运行时，体积与构建风险都不划算；
 * 2. react-native-haptic-feedback 需要新增原生依赖并重新编译，目前
 *    构建环境（CI 2C4G 装不下 skia）无法验证，未验证的原生依赖不能进主干。
 *
 * 折中方案：优先调用原生桥（若将来接入 performHapticFeedback 的桥，
 * 这里自动生效，调用方无需改动），否则在 Android 上用 8ms 极短振动兜底；
 * iOS 上 Vibration 触发的是整机长震（kSystemSoundID_Vibrate，约 400ms），
 * 手感比"不震"更差，因此 iOS 直接跳过，等原生桥就位再开。
 */

type THapticKind = "tap" | "success" | "warn";

/** 原生桥约定：global.FreeTuneHaptics = { tap(), success(), warn() } */
const BRIDGE_KEY = "FreeTuneHaptics";

let enabled = true;

export function setHapticsEnabled(next: boolean) {
    enabled = next;
}

export function isHapticsEnabled() {
    return enabled;
}

function fire(kind: THapticKind) {
    if (!enabled) {
        return;
    }
    const bridge = (global as any)?.[BRIDGE_KEY];
    if (bridge && typeof bridge[kind] === "function") {
        try {
            bridge[kind]();
            return;
        } catch {
            /* 桥异常时安静回落 */
        }
    }
    // 原生桥优先：performHapticFeedback 是真正的系统触感（短促无声、走系统触感设置）
    if (Platform.OS === "android") {
        try {
            NativeSystem.haptic(kind);
            return;
        } catch {
            /* 桥不可用时退回震动兜底 */
        }
    }
    if (Platform.OS !== "android") {
        return;
    }
    // Android：短振动近似轻触。需 AndroidManifest 声明 VIBRATE（普通权限，无弹窗）
    try {
        Vibration.vibrate(kind === "warn" ? 18 : 8);
    } catch {
        /* 部分设备/模拟器无马达，忽略 */
    }
}

/** 点击、切页、开关等常规轻触 */
export function hapticTap() {
    fire("tap");
}

/** 完成类反馈：收藏成功、导入完成、更新完成 */
export function hapticSuccess() {
    fire("success");
}

/** 警示类反馈：删除、失败、超限 */
export function hapticWarn() {
    fire("warn");
}
