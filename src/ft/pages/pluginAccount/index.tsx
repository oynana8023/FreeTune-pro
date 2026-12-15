/**
 * 通用插件账号页（扫码登录）
 *
 * 与酷狗专属页的区别：这里不认任何平台名/版本号，完全按「插件实现了哪些方法」决定能做什么。
 * 一个插件一份账号：QQ 插件登 QQ、网易云插件登网易云，互不覆盖（凭据按 platform 分存储）。
 * 插件没实现的方法，对应按钮直接不出现，而不是点了报「版本过旧」。
 */
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import StatusBar from "@ft/base/statusBar";
import ThemeText from "@ft/base/themeText";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import { getAuthProvider, pluginSupportsAuth } from "@ft/core/authProvider";
import { useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from "react-native";

import pluginManager, { useSortedPlugins } from "@/compat/pluginManager";
import {
    clearAccount,
    readAccount,
    saveAccount,
} from "@/ft/core/pluginAccountStore";
import QRCode from "@/ft/pages/kugouLite/components/QRCode";

type QrPhase = "idle" | "loading" | "waiting" | "scanned" | "expired";

const POLL_INTERVAL = 2000;
const QR_TIMEOUT = 180_000;

export default function PluginAccount() {
    const { platform = "" } = useParams<"plugin-account">();
    const palette = useConceptPalette();
    const plugins = useSortedPlugins();
    const plugin = plugins.find(item => item.platform === platform);

    const [phase, setPhase] = useState<QrPhase>("idle");
    const [content, setContent] = useState("");
    const [account, setAccount] = useState(() =>
        platform ? readAccount(platform) : null,
    );
    const [status, setStatus] = useState<{ loggedIn: boolean; nickname?: string }>(
        { loggedIn: false },
    );
    const [checking, setChecking] = useState(false);
    const [wxPhase, setWxPhase] = useState<QrPhase>("idle");
    const [wxContent, setWxContent] = useState("");
    const wxStart = useRef(0);
    const wxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const qrStartedAt = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const canQrLogin = pluginSupportsAuth(platform);

    const stopPolling = useCallback(() => {
        if (timer.current) {
            clearTimeout(timer.current);
            timer.current = null;
        }
        if (wxTimer.current) {
            clearTimeout(wxTimer.current);
            wxTimer.current = null;
        }
    }, []);

    const refreshStatus = useCallback(async () => {
        const provider = getAuthProvider(platform);
        if (!provider) {
            setStatus({ loggedIn: false });
            return;
        }
        setChecking(true);
        try {
            const result = await provider.getStatus();
            const saved = readAccount(platform);
            setStatus({
                loggedIn: Boolean(result?.loggedIn) || Boolean(saved),
                nickname: result?.nickname ?? saved?.nickname,
            });
        } catch {
            setStatus({ loggedIn: Boolean(readAccount(platform)) });
        } finally {
            setChecking(false);
        }
    }, [platform]);

    useEffect(() => {
        void refreshStatus();
        return () => stopPolling();
    }, [refreshStatus, stopPolling]);

    const poll = useCallback(
        async (key: string) => {
            const provider = getAuthProvider(platform);
            if (!provider) {
                stopPolling();
                setPhase("idle");
                return;
            }
            try {
                const result = await provider.qrPoll(key);
                if (result.status === "success" && result.credential) {
                    stopPolling();
                    saveAccount(platform, result.credential);
                    setAccount(readAccount(platform));
                    setPhase("idle");
                    setContent("");
                    Toast.success("登录成功");
                    await refreshStatus();
                    return;
                }
                if (result.status === "expired" || result.status === "failed") {
                    stopPolling();
                    setPhase("expired");
                    return;
                }
                setPhase(
                    result.status === "scanned" ? "scanned" : "waiting",
                );
            } catch {
                // 网络抖动继续轮询
            }
            if (Date.now() - qrStartedAt.current > QR_TIMEOUT) {
                setPhase("expired");
                stopPolling();
                return;
            }
            timer.current = setTimeout(() => poll(key), POLL_INTERVAL);
        },
        [platform, refreshStatus, stopPolling],
    );

    const startLogin = useCallback(async () => {
        const provider = getAuthProvider(platform);
        if (!provider) {
            Toast.warn("当前插件没有提供扫码登录");
            return;
        }
        setPhase("loading");
        try {
            const ticket = await provider.qrCreate();
            setContent(ticket.content ?? ticket.qrImage ?? "");
            qrStartedAt.current = Date.now();
            setPhase("waiting");
            timer.current = setTimeout(() => poll(ticket.key), POLL_INTERVAL);
        } catch (error) {
            setPhase("idle");
            Toast.warn(
                `生成二维码失败：${String((error as Error)?.message ?? error)}`,
            );
        }
    }, [platform, poll]);

    const logout = useCallback(async () => {
        const provider = getAuthProvider(platform);
        try {
            await provider?.logout();
        } catch {
            // 插件退出失败也清本地，避免「看着已登录其实早失效」
        }
        clearAccount(platform);
        setAccount(null);
        setStatus({ loggedIn: false });
        setContent("");
        setPhase("idle");
        Toast.success("已退出登录");
    }, [platform]);

    const rawMethods = pluginManager.getByPlatform(platform)?.methods as
        | Record<string, unknown>
        | undefined;
    const checkInMethod = rawMethods?.checkIn as
        | (() => Promise<any>)
        | undefined;
    const canCheckIn = typeof checkInMethod === "function";

    const checkIn = useCallback(async () => {
        if (!checkInMethod) {
            return;
        }
        try {
            const result = (await checkInMethod()) ?? {};
            Toast.success(`签到完成${result?.message ? ` · ${String(result.message)}` : ""}`);
        } catch (error) {
            Toast.warn(
                `签到失败：${String((error as Error)?.message ?? error)}`,
            );
        }
    }, [checkInMethod]);

    const raw = useMemo(
        () =>
            (pluginManager.getByPlatform(platform)?.methods ?? {}) as Record<
                string,
                any
            >,
        [platform],
    );
    const canWxLogin =
        typeof raw.loginWxCreate === "function" &&
        typeof raw.loginWxPoll === "function" &&
        typeof raw.loginByWx === "function";

    const pollWx = useCallback(
        async (uuid: string) => {
            try {
                const state = (await raw.loginWxPoll(uuid)) ?? {};
                const code = Number(state.code);
                if (code === 405 && state.wxCode) {
                    stopPolling();
                    setWxPhase("loading");
                    try {
                        const result = (await raw.loginByWx(state.wxCode)) ?? {};
                        const credential =
                            result.credential ?? JSON.stringify(result);
                        saveAccount(platform, String(credential));
                        setAccount(readAccount(platform));
                        setWxPhase("idle");
                        setWxContent("");
                        Toast.success("登录成功");
                        await refreshStatus();
                    } catch (error) {
                        Toast.warn(
                            `微信登录失败：${String(
                                (error as Error)?.message ?? error,
                            )}`,
                        );
                        setWxPhase("idle");
                    }
                    return;
                }
                if (code === 402) {
                    stopPolling();
                    setWxPhase("expired");
                    return;
                }
                setWxPhase(code === 404 ? "scanned" : "waiting");
            } catch {
                // 长轮询超时继续
            }
            if (Date.now() - wxStart.current > QR_TIMEOUT) {
                setWxPhase("expired");
                stopPolling();
                return;
            }
            wxTimer.current = setTimeout(() => pollWx(uuid), 1500);
        },
        [platform, refreshStatus, stopPolling, raw],
    );

    const startWx = useCallback(async () => {
        setWxPhase("loading");
        try {
            const ticket = (await raw.loginWxCreate()) ?? {};
            if (!ticket.uuid || !ticket.content) {
                throw new Error("插件没有返回微信二维码");
            }
            setWxContent(String(ticket.content));
            wxStart.current = Date.now();
            setWxPhase("waiting");
            void pollWx(String(ticket.uuid));
        } catch (error) {
            setWxPhase("idle");
            Toast.warn(
                `生成微信二维码失败：${String(
                    (error as Error)?.message ?? error,
                )}`,
            );
        }
    }, [pollWx, raw]);

    const loggedIn = status.loggedIn || Boolean(account);

    return (
        <VerticalSafeAreaView style={style.wrapper}>
            <StatusBar />
            <ConceptBackground />
            <AppBar>{plugin?.name ?? platform}</AppBar>
            <ScrollView
                style={style.scroll}
                contentContainerStyle={style.scrollContent}>
                <View style={style.card}>
                    <ThemeText style={style.cardTitle}>
                        {loggedIn
                            ? `已登录${status.nickname ? ` · ${status.nickname}` : ""}`
                            : "未登录"}
                    </ThemeText>
                    {checking ? (
                        <ActivityIndicator size="small" />
                    ) : null}
                    <ThemeText style={style.cardHint}>
                        账号按插件分开保存：每个音源各登各的，互不覆盖。登录态只存本机。
                    </ThemeText>
                </View>

                {!canQrLogin ? (
                    <View style={style.card}>
                        <ThemeText style={style.cardHint}>
                            该插件没有提供扫码登录方法（loginQrCreate / loginQrPoll），
                            App 不会替它猜接口。
                        </ThemeText>
                    </View>
                ) : (
                    <View style={style.card}>
                        <ThemeText style={style.cardTitle}>扫码登录</ThemeText>
                        {content ? (
                            <View style={style.qrBox}>
                                <QRCode
                                    content={content}
                                    size={rpx(360)}
                                    color={palette.text}
                                    background="#FFFFFF"
                                />
                            </View>
                        ) : null}
                        <ThemeText style={style.cardHint}>
                            {
                                {
                                    idle: "点下面的按钮获取二维码",
                                    loading: "正在获取二维码…",
                                    waiting: "等待扫码…",
                                    scanned: "已扫码，请在手机上确认",
                                    expired: "二维码已过期，请重新获取",
                                }[phase]
                            }
                        </ThemeText>
                        <Pressable
                            style={[style.button, { backgroundColor: palette.accent }]}
                            onPress={
                                phase === "loading" ? undefined : startLogin
                            }>
                            {phase === "loading" ? (
                                <ActivityIndicator size="small" color="#FFFFFF" />
                            ) : (
                                <ThemeText style={style.buttonText}>
                                    {content ? "重新获取二维码" : "生成二维码"}
                                </ThemeText>
                            )}
                        </Pressable>
                    </View>
                )}

                {canWxLogin ? (
                    <View style={style.card}>
                        <ThemeText style={style.cardTitle}>微信扫码登录</ThemeText>
                        {wxContent ? (
                            <View style={style.qrBox}>
                                <QRCode
                                    content={wxContent}
                                    size={rpx(360)}
                                    color={palette.text}
                                    background="#FFFFFF"
                                />
                            </View>
                        ) : null}
                        <ThemeText style={style.cardHint}>
                            {
                                {
                                    idle: "点下面的按钮获取微信二维码",
                                    loading: "正在获取…",
                                    waiting: "请用微信扫码",
                                    scanned: "已扫码，请在微信里确认",
                                    expired: "二维码已过期，请重新获取",
                                }[wxPhase]
                            }
                        </ThemeText>
                        <Pressable
                            style={[style.button, style.ghostButton]}
                            onPress={
                                wxPhase === "loading" ? undefined : startWx
                            }>
                            {wxPhase === "loading" ? (
                                <ActivityIndicator size="small" />
                            ) : (
                                <ThemeText style={style.ghostButtonText}>
                                    {wxContent ? "重新获取微信二维码" : "生成微信二维码"}
                                </ThemeText>
                            )}
                        </Pressable>
                    </View>
                ) : null}

                {loggedIn ? (
                    <View style={style.card}>
                        <ThemeText style={style.cardTitle}>账号操作</ThemeText>
                        {canCheckIn ? (
                            <Pressable
                                style={[style.button, style.ghostButton]}
                                onPress={checkIn}>
                                <ThemeText style={style.ghostButtonText}>
                                    手动签到
                                </ThemeText>
                            </Pressable>
                        ) : null}
                        <Pressable
                            style={[style.button, style.ghostButton]}
                            onPress={logout}>
                            <ThemeText style={style.ghostButtonText}>
                                退出登录
                            </ThemeText>
                        </Pressable>
                    </View>
                ) : null}

                <ThemeText style={style.footer}>
                    {
                        "想换一个音源登录：回设置页选对应插件的账号入口，各插件账号互相独立。"
                    }
                </ThemeText>
            </ScrollView>
        </VerticalSafeAreaView>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            flex: 1,
        },
        scroll: {
            flex: 1,
        },
        scrollContent: {
            paddingHorizontal: rpx(24),
            paddingBottom: rpx(48),
            gap: rpx(20),
        },
        card: {
            backgroundColor: "#FFFFFF",
            borderRadius: rpx(20),
            padding: rpx(24),
            gap: rpx(16),
        },
        cardTitle: {
            fontSize: rpx(30),
        },
        cardHint: {
            fontSize: rpx(23),
            opacity: 0.7,
            lineHeight: rpx(34),
        },
        qrBox: {
            alignSelf: "center",
            padding: rpx(16),
            backgroundColor: "#FFFFFF",
            borderRadius: rpx(12),
        },
        button: {
            height: rpx(88),
            borderRadius: rpx(44),
            alignItems: "center",
            justifyContent: "center",
        },
        buttonText: {
            fontSize: rpx(28),
            color: "#FFFFFF",
        },
        ghostButton: {
            backgroundColor: "transparent",
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: "rgba(0,0,0,0.18)",
        },
        ghostButtonText: {
            fontSize: rpx(28),
        },
        footer: {
            fontSize: rpx(22),
            opacity: 0.6,
            paddingHorizontal: rpx(8),
        },
    }),
);
