import { showDialog } from "@ft/components/dialogs/useDialog";
import i18n from "@ft/i18n";
import { isApkInstallAvailable } from "@ft/native/apkInstaller";
import checkUpdate, { expandApkSources, IUpdateApk } from "@ft/utils/checkUpdate";
import { errorLog } from "@ft/utils/log";
import PersistStatus from "@ft/utils/persistStatus";
import Toast from "@ft/utils/toast";
import { compare } from "compare-versions";
import { useEffect, useRef } from "react";
import { AppState, AppStateStatus } from "react-native";
import DeviceInfo from "react-native-device-info";

/** 根据设备 ABI 选出匹配字段的原始值（arm64 优先，逐级回退到 universal） */
function pickApkSource(apk?: IUpdateApk) {
    if (!apk) return undefined;
    let abi = "";
    try {
        // supportedAbisSync 首个元素为设备主 ABI，如 arm64-v8a / armeabi-v7a
        abi = (DeviceInfo.supportedAbisSync?.()[0] ?? "").toLowerCase();
    } catch {
        // 取不到 ABI 时用 universal
    }
    if (abi.includes("arm64")) return apk.arm64 ?? apk.universal;
    if (abi.includes("armeabi") || abi === "armv7") return apk.arm32 ?? apk.universal;
    if (abi.includes("x86_64")) return apk.x64 ?? apk.universal;
    if (abi.includes("x86")) return apk.x86 ?? apk.universal;
    return apk.universal;
}

/** 选出匹配 ABI 的 APK 候选源列表（自动补充加速镜像，按顺序回退） */
function pickApkUrls(apk?: IUpdateApk): string[] {
    // 若主 ABI 未配置，补一次 universal，避免某些 ABI 字段缺失导致无源可用
    const primary = pickApkSource(apk);
    const sources = expandApkSources(primary);
    if (sources.length === 0 && apk?.universal) {
        return expandApkSources(apk.universal);
    }
    return sources;
}

export const checkUpdateAndShowResult = (
    showToast = false,
    checkSkip = false,
) => {
    checkUpdate()
        .then(updateInfo => {
            // 全部更新源都连不上：手动检查时明确提示网络问题，自动检查静默不打扰
            if (!updateInfo || !updateInfo.reachable) {
                if (showToast) {
                    Toast.warn(i18n.t("checkUpdate.error.networkFailed"));
                }
                return;
            }
            if (updateInfo.needUpdate) {
                const { data } = updateInfo;
                const skipVersion = PersistStatus.get("app.skipVersion");
                // 跳过版本可能被脏数据污染，比较失败不应中断更新提示
                if (checkSkip && skipVersion) {
                    try {
                        if (compare(skipVersion, data.version, ">=")) return;
                    } catch (e) {
                        errorLog("跳过版本号比较失败", String(e));
                    }
                }
                const apkUrls = isApkInstallAvailable ? pickApkUrls(data.apk) : [];
                showDialog("DownloadDialog", {
                    version: data.version,
                    content: data.changeLog,
                    fromUrl: data.download[0] ?? "",
                    backUrl: data.download[1],
                    // apkUrl 保留为兼容字段（浏览器兜底逻辑/旧判断用），取首选源
                    apkUrl: apkUrls[0],
                    apkUrls,
                });
            } else if (showToast) {
                Toast.success(i18n.t("checkUpdate.error.latestVersion"));
            }
        })
        .catch(e => errorLog("检查更新流程异常", e));
};

export default function (callOnMount = true) {
    // 用 ref 固定首帧值，既保持「只在挂载时检查一次」语义，又消除依赖告警
    const callOnMountRef = useRef(callOnMount);
    const checkRef = useRef(checkUpdateAndShowResult);
    checkRef.current = checkUpdateAndShowResult;
    const lastCheckRef = useRef(0);

    useEffect(() => {
        const runIfAllowed = () => {
            const now = Date.now();
            // 30 秒内不重复检查，避免启动时与回前台叠加请求
            if (now - lastCheckRef.current < 30_000) return;
            lastCheckRef.current = now;
            checkRef.current(false, true);
        };

        if (callOnMountRef.current) {
            runIfAllowed();
        }

        // 回到前台时补检一次：覆盖「启动时网络不通、稍后恢复」的场景
        const onAppStateChange = (nextState: AppStateStatus) => {
            if (nextState === "active") {
                runIfAllowed();
            }
        };
        const subscription = AppState.addEventListener("change", onAppStateChange);
        return () => subscription?.remove();
    }, []);

    return checkUpdateAndShowResult;
}
