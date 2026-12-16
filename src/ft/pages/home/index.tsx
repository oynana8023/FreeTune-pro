import ConceptBackground from "@ft/base/conceptBackground";
import HorizontalSafeAreaView from "@ft/base/horizontalSafeAreaView";
import StatusBar from "@ft/base/statusBar";
import ConceptTabBar, { TConceptTab } from "@ft/components/conceptTabBar";
import { useInDesktopShell } from "@ft/components/desktopShell";
import MusicBar from "@ft/components/musicBar";
import { pluginSupportsAuth, getAuthProvider } from "@ft/core/authProvider";
import { useI18N } from "@ft/i18n";
import Mine from "@ft/pages/mine";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import Theme from "@ft/theme";
import globalStyle from "@ft/tokens/globalStyle";
import { createDrawerNavigator } from "@react-navigation/drawer";
import React, { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useCurrentMusic } from "@/compat/trackPlayer";
import Onboarding, { onboardingDone } from "@/ft/components/onboarding";
import { showLoginNoticeOnce } from "@/ft/core/loginNotice";
import { markHomeReady } from "@/ft/core/perfBaseline";
import { pushCredentialToPlugin, readAccount } from "@/ft/core/pluginAccountStore";
import {
    pushCookieToPlugin,
    resolveInstalledPlatform,
    useExtensionInstalled,
} from "@/ft/extensions/kugouLite";
import { cookieHealth } from "@/ft/extensions/kugouLite/accountBridge";

import HomeDrawer from "./components/drawer";
import HomeBody from "./components/homeBody";
import NavBar from "./components/navBar";


let healthChecked = false;

function Home() {
    const navigate = useNavigate();
    const kugouInstalled = useExtensionInstalled();
    const { t } = useI18N();
    const [tab, setTab] = useState<TConceptTab>("discover");
    const inDesktop = useInDesktopShell();
    const currentMusic = useCurrentMusic();

    // 首屏基线：首页第一次挂载就算「用户能看见内容」，记一次，之后返回首页不重复计
    useEffect(() => {
        markHomeReady();
    }, []);

    // 酷狗概念版扩展：启动时校验一次登录态，临期/失效给一次提醒
    useEffect(() => {
        if (!kugouInstalled || healthChecked) {
            return;
        }
        healthChecked = true;
        // 冷启动时把已存的登录态再写一遍进插件变量（插件重装/升级后变量会丢）
        pushCookieToPlugin();
        /*
         * 已登录就不再走「健康检查后再决定要不要弹」这条：
         * cookieHealth 依赖插件 getAuthStatus 当场回包，冷启动时插件变量刚推、
         * 或网络抖一下就会误判成「没登录」，于是每天都弹一次登录提醒。
         * 本地有凭据就说明用户登录过，这时的弹窗只会让人觉得「系统没认出我」。
         */
        const installedPlatform = resolveInstalledPlatform();
        if (installedPlatform && readAccount(installedPlatform)) {
            return;
        }
        // 空壳原则：不再自动检查/下载插件更新，安装与升级都由用户自己导入
        cookieHealth()
            .then((result: { valid: boolean; daysLeft: number }) => {
                const needLogin = !result.valid;
                const nearlyExpired = result.daysLeft >= 0 && result.daysLeft <= 7;
                if (!needLogin && !nearlyExpired) {
                    return;
                }
                // 同一天最多一次，且给「去登录 / 今日不再提醒」两条路；
                // 没登录也能放歌，所以这里不做拦截，只是把提示收敛成一个入口
                showLoginNoticeOnce({
                    title: t("login.notice.title"),
                    body: t("login.notice.body"),
                    goText: t("login.notice.go"),
                    snoozeText: t("login.notice.snooze"),
                    onGo: () => navigate(ROUTE_PATH.KUGOU_ACCOUNT),
                });
            })
            .catch(() => undefined);
    // navigate 来自 router，引用稳定；放进依赖会让 eslint 满意且不会多跑
    }, [kugouInstalled, t, navigate]);

    /*
     * 多音源登录提醒：不再只看酷狗。
     * 当前出声的插件声明了登录能力、本地没有凭据、插件自检也说没登录时才提示，
     * 「去登录」直接进该插件自己的账号页（各插件账号互相独立）。
     */
    useEffect(() => {
        const platform = currentMusic?.platform;
        if (!platform) {
            return;
        }
        if (platform === "kugou-lite" || platform === "kg-lite") {
            return; // 酷狗走上面那段专属提示
        }
        if (!pluginSupportsAuth(platform)) {
            return;
        }
        if (readAccount(platform)) {
            pushCredentialToPlugin(platform);
            return;
        }
        void getAuthProvider(platform)
            ?.getStatus()
            .then(status => {
                if (status?.loggedIn) {
                    return;
                }
                showLoginNoticeOnce({
                    title: t("login.notice.title"),
                    body: t("login.notice.body"),
                    goText: t("login.notice.go"),
                    snoozeText: t("login.notice.snooze"),
                    onGo: () =>
                        navigate(ROUTE_PATH.PLUGIN_ACCOUNT, { platform }),
                });
            })
            .catch(() => undefined);
    }, [currentMusic?.platform, navigate, t]);

    // 收听时长采集已上移到 BootstrapComponent（常驻根组件），
    // 避免离开 Home 后漏记；此处不再重复挂载。

    // 桌面模式：底部 TabBar 由左侧常驻导航取代，隐藏；
    // 其余（竖屏 / 横屏播放页）保持原样。
    return (
        <SafeAreaView edges={["top", "bottom"]} style={styles.appWrapper}>
            <ConceptBackground />
            <HomeStatusBar />
            <HorizontalSafeAreaView style={globalStyle.flex1}>
                {tab === "discover" ? (
                    <>
                        <NavBar />
                        {/* 新首页本身具备响应式能力，横屏不再走单独分支 */}
                        <HomeBody />
                    </>
                ) : (
                    <Mine />
                )}
            </HorizontalSafeAreaView>
            {/* 桌面模式：右侧内容区不再放 MusicBar（左侧侧栏已有当前播放卡片，
                避免重复且节省竖向空间）；竖屏保留原播放条。 */}
            {!inDesktop ? <MusicBar /> : null}
            {/* 首次启动讲清「装源 → 登录 → 权限」，看过一次就不再出现 */}
            {!onboardingDone() ? <Onboarding /> : null}
            {!inDesktop ? (
                <ConceptTabBar
                    tab={tab}
                    onChange={setTab}
                    onPlayPress={() => navigate(ROUTE_PATH.MUSIC_DETAIL)}
                />
            ) : null}
        </SafeAreaView>
    );
}

function HomeStatusBar() {
    const theme = Theme.useTheme();

    return (
        <StatusBar
            backgroundColor="transparent"
            barStyle={theme.dark ? undefined : "dark-content"}
        />
    );
}

// function Body() {
//     const orientation = useOrientation();
//     return (
//         <ScrollView
//             style={[
//                 styles.appWrapper,
//                 orientation === 'horizontal' ? styles.flexRow : null,
//             ]}>
//             <Operations orientation={orientation} />
//         </ScrollView>
//     );
// }

const LeftDrawer = createDrawerNavigator();
export default function App() {
    return (
        <LeftDrawer.Navigator
            screenOptions={{
                headerShown: false,
                // 菜单按钮在「我的」页右上角，抽屉也从右侧滑出，方向一致
                drawerPosition: "right",
                drawerStyle: {
                    width: "80%",
                },
            }}
            initialRouteName="HOME-MAIN"
            drawerContent={props => <HomeDrawer {...props} />}>
            <LeftDrawer.Screen name="HOME-MAIN" component={Home} />
        </LeftDrawer.Navigator>
    );
}

const styles = StyleSheet.create({
    appWrapper: {
        flexDirection: "column",
        flex: 1,
    },
    flexRow: {
        flexDirection: "row",
    },
});
