/**
 * FreeTune 1.0.4.0 应用根页面（组合根的第二层）
 *
 * 结构与我们 1.0.3.x 完全一致：
 *   Provider 树 → 页面背景 → 桌面式外框(DesktopShell) → 平铺 NativeStack
 *   → 面板 / 对话框 / Toast / Portal 四个宿主
 *
 * 上层用我们自己的路由表（@ft/router/routes）与暖阳主题；页面实现全部在 @ft/pages。
 */


import { PortalHost } from "@ft/base/portal";
import { ToastBaseComponent } from "@ft/base/toast";
import DesktopShell from "@ft/components/desktopShell";
import Dialogs from "@ft/components/dialogs";
import ErrorBoundary from "@ft/components/errorBoundary";
import Panels from "@ft/components/panels";
import { useIsWideLayout } from "@ft/hooks/useOrientation";
import { routes } from "@ft/router/routes";
import Theme from "@ft/theme";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { useEffect, useMemo } from "react";
import { AppState, useColorScheme } from "react-native";

import { useAppConfig } from "@/compat/appConfig";

import { beginSession, endSession, warnIfAbnormal } from "@ft/core/crashGuard";
import { startPluginWatchdog } from "@ft/core/pluginWatchdog";

import { Providers } from "./providers";

// RN 0.88 起 edge-to-edge 为默认，StatusBar 的 setBackgroundColor/setTranslucent 已移除

const Stack = createNativeStackNavigator<any>();

/**
 * 跟随系统主题：设置页的开关本身只写配置，真正切换要有人监听系统深浅色变化。
 * 1.0.3.x 是在 BootstrapComponent 里做的，这一层搬到组合根，语义一致
 * （跟随期间系统变化会覆盖用户手动选择，这也是旧版行为）。
 */
function SystemThemeSync() {
    const followSystem = useAppConfig("theme.followSystem");
    const colorScheme = useColorScheme();

    useEffect(() => {
        if (!followSystem) return;
        if (colorScheme === "dark") Theme.setTheme("p-dark");
        else if (colorScheme === "light") Theme.setTheme("p-light");
    }, [colorScheme, followSystem]);

    return null;
}

/** 会话标记：启动时判断上次是否异常退出，切后台时标记正常结束 */
function SessionGuard() {
    // 插件看门狗：整个 App 生命周期只在根节点起一次
    useEffect(() => startPluginWatchdog(), []);
    useEffect(() => {
        const state = beginSession();
        warnIfAbnormal(state.abnormal);
        const sub = AppState.addEventListener("change", next => {
            if (next !== "active") {
                endSession();
            }
        });
        return () => sub.remove();
    }, []);
    return null;
}

function Root() {
    const desktop = useIsWideLayout();

    // 宽屏侧栏切页 = 瞬时替换，不留整页滑动；竖屏保留原生转场手感
    const screenOptions = useMemo(
        () => ({
            headerShown: false,
            animation: desktop ? ("none" as const) : ("slide_from_right" as const),
            animationDuration: desktop ? 0 : 100,
        }),
        [desktop],
    );

    return (
        <Providers>
            <SessionGuard />
            <SystemThemeSync />
            <ErrorBoundary>
                <DesktopShell>
                    <Stack.Navigator
                        initialRouteName={routes[0]?.path}
                        screenOptions={screenOptions}>
                        {routes.map(route => (
                            <Stack.Screen
                                key={route.path}
                                name={route.path}
                                component={route.component}
                            />
                        ))}
                    </Stack.Navigator>
                </DesktopShell>
                <Panels />
                <Dialogs />
                <ToastBaseComponent />
                <PortalHost />
            </ErrorBoundary>
        </Providers>
    );
}

export default Root;
