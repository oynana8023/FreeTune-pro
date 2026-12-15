/**
 * 「检查更新」的统一提示（关于页 / 侧栏共用）
 *
 * 手动触发，不做后台轮询：用户点了才查，查到就一条提示 + 一个「去下载」按钮。
 * 跳转 GitHub Releases 页，不在 App 内下载安装包（避免包外热更带来的签名/权限风险）。
 */
import i18n from "@ft/i18n";
import Toast from "@ft/utils/toast";
import { Linking } from "react-native";

import { RELEASE_PAGE, checkAppUpdate } from "@/ft/extensions/appUpdate";

let running = false;

export default async function promptAppUpdate(
    currentVersion: string,
): Promise<void> {
    if (running) {
        return;
    }
    running = true;
    try {
        const result = await checkAppUpdate(currentVersion);
        if (!result.reachable) {
            // 「仓库还没有发布版本」不是故障，别用网络失败的口气吓用户
            if (result.status === "no-release") {
                Toast.success(
                    i18n.t("checkUpdate.noRelease", { version: currentVersion }),
                    {
                        type: "success",
                        actionText: i18n.t("checkUpdate.openPage"),
                        onActionClick: () => void Linking.openURL(RELEASE_PAGE),
                    },
                );
                return;
            }
            Toast.warn(i18n.t("checkUpdate.failed"), {
                type: "warn",
                actionText: i18n.t("checkUpdate.openPage"),
                onActionClick: () => void Linking.openURL(RELEASE_PAGE),
            });
            return;
        }
        if (!result.hasUpdate || !result.latest) {
            Toast.success(`${i18n.t("checkUpdate.error.latestVersion")}（v${currentVersion}）`);
            return;
        }
        const latestUrl = result.latest.url || RELEASE_PAGE;
        Toast.success(
            i18n.t("checkUpdate.found", { version: result.latest.version }),
            {
                type: "success",
                actionText: i18n.t("checkUpdate.openPage"),
                onActionClick: () => void Linking.openURL(latestUrl),
                duration: 6000,
            },
        );
    } catch {
        Toast.warn(i18n.t("checkUpdate.failed"), {
            type: "warn",
            actionText: i18n.t("checkUpdate.openPage"),
            onActionClick: () => void Linking.openURL(RELEASE_PAGE),
        });
    } finally {
        running = false;
    }
}
