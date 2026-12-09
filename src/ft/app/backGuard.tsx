/**
 * 根级返回键拦截：一级页面（发现页 / 我的等，导航栈已到底）不直接退桌面
 *
 * 规则：
 * - 还能返回上一层（栈里还有页面）→ 放行，由导航正常 pop；
 * - 已在一级页 → 第一次只提示「再按一次退出应用」，2 秒内再按才真正退出；
 * - 弹窗 / 面板自己注册的返回监听先于这里执行，不受影响。
 */
import i18n from "@ft/i18n";
import { navigationRef } from "@ft/router";
import Toast from "@ft/utils/toast";
import { useEffect, useRef } from "react";
import { BackHandler } from "react-native";

/** 两次返回之间的有效窗口（毫秒） */
const EXIT_WINDOW_MS = 2000;

export default function BackGuard() {
    const lastPressAt = useRef(0);

    useEffect(() => {
        const sub = BackHandler.addEventListener("hardwareBackPress", () => {
            if (navigationRef.isReady() && navigationRef.canGoBack()) {
                return false;
            }
            const now = Date.now();
            if (now - lastPressAt.current < EXIT_WINDOW_MS) {
                BackHandler.exitApp();
                return true;
            }
            lastPressAt.current = now;
            Toast.warn(i18n.t("app.exitConfirm"));
            return true;
        });
        return () => sub.remove();
    }, []);

    return null;
}
