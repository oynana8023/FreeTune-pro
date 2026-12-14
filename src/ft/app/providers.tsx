/**
 * FreeTune 1.0.4.0 组合根 —— Provider 树
 *
 * 只用「引擎级」能力（手势 / 安全区 / server-state 缓存 / 导航容器），
 * 视觉与主题一律用我们自己的 `@ft/theme`（暖阳色板），不接上游 design 体系。
 */
import BackGuard from "@ft/app/backGuard";
import PageBackground from "@ft/base/pageBackground";
import GateHost from "@ft/components/gate/GateHost";
import { currentRouteAtom, navigationRef } from "@ft/router";
import Theme from "@ft/theme";
import {
    NavigationContainer,
    type NavigationState,
} from "@react-navigation/native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { type ReactNode } from "react";
import { StyleSheet } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { ReduceMotion, ReducedMotionConfig } from "react-native-reanimated";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { sessionLog } from "@/core/sessionLog";


/** server-state 基线：推荐/榜单等易变结果由各自 useQuery 覆盖 staleTime */
const queryClient = new QueryClient({
    defaultOptions: {
        queries: {
            staleTime: 5 * 60 * 1000,
            gcTime: 10 * 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
        },
    },
});

/** 取栈顶路由名（本项目所有页面平铺在同一个 NativeStack 里） */
function focusedRouteName(state: NavigationState | undefined): string {
    if (!state) return "home";
    return state.routes[state.index]?.name ?? "home";
}

export function Providers({ children }: { children: ReactNode }) {
    const theme = Theme.useTheme();
    const setCurrentRoute = useSetAtom(currentRouteAtom);

    return (
        <GestureHandlerRootView style={styles.root}>
            <KeyboardProvider preload={false}>
                <ReducedMotionConfig mode={ReduceMotion.System} />
                <SafeAreaProvider>
                    <QueryClientProvider client={queryClient}>
                        <PageBackground />
                        <NavigationContainer
                            ref={navigationRef}
                            theme={theme}
                            onStateChange={state => {
                                const route = focusedRouteName(state);
                                setCurrentRoute(route);
                                // 页面跳转也算一次「操作」，出问题时可回放用户点到了哪里
                                sessionLog.action('ui', '进入页面', route);
                            }}>
                            {children}
                        </NavigationContainer>
                        <BackGuard />
                        <GateHost />
                    </QueryClientProvider>
                </SafeAreaProvider>
            </KeyboardProvider>
        </GestureHandlerRootView>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
});
