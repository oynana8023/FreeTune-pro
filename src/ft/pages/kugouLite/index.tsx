/**
 * 酷狗音乐概念版账号页（扩展包安装后才出现在设置里）
 *
 * 三块：登录（扫码 / 手机号验证码）、登录态与签到、退出登录。
 * 登录成功把 token 写进插件变量并做一次取链自检，确保“能登录”等于“真能播”。
 */
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import StatusBar from "@ft/base/statusBar";
import ThemeText from "@ft/base/themeText";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import HumanCheck from "@ft/components/humanCheck";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";

import { pushCookieToPlugin } from "@/ft/extensions/kugouLite";
import {
    clearCookie,
    dailyCheckIn,
    fetchAccount,
    lastCheckIn,
    loginBySms,
    qrCreate,
    qrPoll,
    readCookie,
    saveCookie,
    selfCheck,
    sendSmsCode,
    wxLogin,
    wxQrCreate,
    wxQrPoll,
} from "@/ft/extensions/kugouLite/api";


import QRCode from "./components/QRCode";

import type { AccountInfo, KugouCookie } from "@/ft/extensions/kugouLite/api";

type QrPhase = "idle" | "loading" | "waiting" | "scan-confirm" | "expired";

const POLL_INTERVAL = 2000;
const QR_TIMEOUT = 180_000;

export default function KugouLiteAccount() {
    const { t } = useI18N();
    const palette = useConceptPalette();

    const [cookie, setCookie] = useState<KugouCookie | null>(readCookie());
    const [account, setAccount] = useState<AccountInfo | null>(null);
    const [busy, setBusy] = useState(false);
    const [checking, setChecking] = useState(false);

    const [qrPhase, setQrPhase] = useState<QrPhase>("idle");
    const [_qrKey, setQrKey] = useState("");
    const [qrContent, setQrContent] = useState("");
    const qrStartedAt = useRef(0);
    const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [mobile, setMobile] = useState("");
    const [code, setCode] = useState("");
    const [codeSent, setCodeSent] = useState(false);
    const [countdown, setCountdown] = useState(0);

    const [wxPhase, setWxPhase] = useState<QrPhase>("idle");
    const [wxContent, setWxContent] = useState("");
    const wxStartedAt = useRef(0);
    const wxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [checkInRecord, setCheckInRecord] = useState(lastCheckIn());
    /** 短信属于敏感动作：必须先过本地人机验证 */
    const [humanVisible, setHumanVisible] = useState(false);

    const stopPolling = useCallback(() => {
        if (pollTimer.current) {
            clearTimeout(pollTimer.current);
            pollTimer.current = null;
        }
    }, []);

    const finishLogin = useCallback(
        async (token: string, userid: string) => {
            saveCookie({ token, userid, expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 });
            pushCookieToPlugin();
            setCookie(readCookie());
            setQrPhase("idle");
            setBusy(false);
            Toast.success(t("kugouLite.loginSuccess"));
            try {
                const ok = await selfCheck();
                if (!ok) {
                    Toast.warn(t("kugouLite.selfCheckFail"));
                }
                const info = await fetchAccount();
                setAccount(info);
            } catch {
                // 详情拿不到不影响已登录状态
            }
            try {
                const record = await dailyCheckIn();
                setCheckInRecord(record);
                if (record.ok) {
                    Toast.success(t("kugouLite.checkInDone", { msg: record.message }));
                }
            } catch {
                // 签到失败下次进页面再补
            }
        },
        [t],
    );

    const pollQr = useCallback(
        async (key: string) => {
            try {
                const state = await qrPoll(key);
                if (state.status === 4 && state.token) {
                    stopPolling();
                    await finishLogin(state.token, state.userid || "0");
                    return;
                }
                if (state.status === 0) {
                    setQrPhase("expired");
                    stopPolling();
                    return;
                }
                setQrPhase(state.status === 2 ? "scan-confirm" : "waiting");
            } catch {
                // 网络抖动继续轮询
            }
            if (Date.now() - qrStartedAt.current > QR_TIMEOUT) {
                setQrPhase("expired");
                stopPolling();
                return;
            }
            pollTimer.current = setTimeout(() => pollQr(key), POLL_INTERVAL);
        },
        [finishLogin, stopPolling],
    );

    const startQrLogin = useCallback(async () => {
        setQrPhase("loading");
        try {
            const { key, content } = await qrCreate();
            setQrKey(key);
            setQrContent(content);
            qrStartedAt.current = Date.now();
            setQrPhase("waiting");
            pollQr(key);
        } catch (error) {
            setQrPhase("idle");
            Toast.warn((error as Error).message);
        }
    }, [pollQr]);

    const cancelQr = useCallback(() => {
        stopPolling();
        setQrPhase("idle");
    }, [stopPolling]);

    const stopWxPoll = useCallback(() => {
        if (wxTimer.current) {
            clearTimeout(wxTimer.current);
            wxTimer.current = null;
        }
    }, []);

    const pollWx = useCallback(
        async (uuid: string) => {
            try {
                const state = await wxQrPoll(uuid);
                if (state.code === 405 && state.wxCode) {
                    stopWxPoll();
                    setWxPhase("loading");
                    try {
                        const result = await wxLogin(state.wxCode);
                        await finishLogin(result.token, result.userid);
                    } catch (error) {
                        Toast.warn((error as Error).message);
                    } finally {
                        setWxPhase("idle");
                    }
                    return;
                }
                if (state.code === 402) {
                    setWxPhase("expired");
                    stopWxPoll();
                    return;
                }
                setWxPhase(state.code === 404 ? "scan-confirm" : "waiting");
            } catch {
                // 长轮询偶尔超时，继续下一轮
            }
            if (Date.now() - wxStartedAt.current > QR_TIMEOUT) {
                setWxPhase("expired");
                stopWxPoll();
                return;
            }
            wxTimer.current = setTimeout(() => pollWx(uuid), 1500);
        },
        [finishLogin, stopWxPoll],
    );

    const startWxLogin = useCallback(async () => {
        setWxPhase("loading");
        try {
            const { uuid, content } = await wxQrCreate();
            setWxContent(content);
            wxStartedAt.current = Date.now();
            setWxPhase("waiting");
            pollWx(uuid);
        } catch (error) {
            setWxPhase("idle");
            Toast.warn((error as Error).message);
        }
    }, [pollWx]);

    const cancelWx = useCallback(() => {
        stopWxPoll();
        setWxPhase("idle");
    }, [stopWxPoll]);

    useEffect(() => {
        let alive = true;
        (async () => {
            const saved = readCookie();
            if (!saved) {
                return;
            }
            pushCookieToPlugin();
            try {
                const info = await fetchAccount();
                if (alive) {
                    setAccount(info);
                }
            } catch {
                // 无网络时保留本地状态
            }
            try {
                const record = await dailyCheckIn();
                if (alive) {
                    setCheckInRecord(record);
                }
            } catch {
                // 签到失败不影响页面
            }
        })();
        return () => {
            alive = false;
            stopPolling();
            stopWxPoll();
        };
    }, [stopPolling, stopWxPoll]);

    useEffect(() => {
        if (countdown <= 0) {
            return;
        }
        const timer = setTimeout(() => setCountdown(value => value - 1), 1000);
        return () => clearTimeout(timer);
    }, [countdown]);

    const handleSendCode = useCallback(async () => {
        if (!/^1\d{10}$/.test(mobile)) {
            Toast.warn(t("kugouLite.mobileInvalid"));
            return;
        }
        // 先要人机验证，确认是真人操作再发短信
        setHumanVisible(true);
        return;
    }, [mobile, t]);

    const doSendCode = useCallback(async () => {
        setHumanVisible(false);
        setBusy(true);
        try {
            await sendSmsCode(mobile);
            setCodeSent(true);
            setCountdown(60);
            Toast.success(t("kugouLite.codeSent"));
        } catch (error) {
            Toast.warn((error as Error).message);
        } finally {
            setBusy(false);
        }
    }, [mobile, t]);

    const handleSmsLogin = useCallback(async () => {
        if (!/^1\d{10}$/.test(mobile)) {
            Toast.warn(t("kugouLite.mobileInvalid"));
            return;
        }
        if (!code.trim()) {
            Toast.warn(t("kugouLite.codeEmpty"));
            return;
        }
        setBusy(true);
        try {
            const result = await loginBySms(mobile, code.trim());
            await finishLogin(result.token, result.userid);
            // 手机号与验证码只用于本次登录，成功后立刻从内存清掉
            setCode("");
            setMobile("");
        } catch (error) {
            Toast.warn((error as Error).message);
        } finally {
            setBusy(false);
        }
    }, [code, finishLogin, mobile, t]);

    const handleCheckIn = useCallback(async () => {
        setChecking(true);
        try {
            const record = await dailyCheckIn(true);
            setCheckInRecord(record);
            if (record.ok) {
                Toast.success(t("kugouLite.checkInDone", { msg: record.message }));
            } else {
                Toast.warn(record.message || t("kugouLite.checkInFail"));
            }
        } catch (error) {
            Toast.warn((error as Error).message);
        } finally {
            setChecking(false);
        }
    }, [t]);

    const handleLogout = useCallback(() => {
        clearCookie();
        pushCookieToPlugin();
        setCookie(null);
        setAccount(null);
        Toast.success(t("kugouLite.logoutDone"));
    }, [t]);

    const loggedIn = Boolean(cookie?.token);
    const expireText = account?.vipEndTime
        ? new Date(account.vipEndTime * 1000).toLocaleDateString()
        : t("kugouLite.vipUnknown");

    return (
        <VerticalSafeAreaView>
            <StatusBar />
            <ConceptBackground />
            <AppBar>{t("kugouLite.title")}</AppBar>
            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled">
                {/* 状态卡 */}
                <View style={[styles.card, { backgroundColor: palette.surfaceGlass }]}>
                    <View style={styles.cardHeader}>
                        <ThemeText style={styles.cardTitle}>
                            {loggedIn
                                ? account?.nickname || t("kugouLite.loggedIn")
                                : t("kugouLite.notLoggedIn")}
                        </ThemeText>
                        <View
                            style={[
                                styles.badge,
                                {
                                    backgroundColor: loggedIn
                                        ? palette.accentSoft
                                        : palette.surface,
                                },
                            ]}>
                            <ThemeText style={styles.badgeText}>
                                {loggedIn ? t("kugouLite.badgeOk") : t("kugouLite.badgeIdle")}
                            </ThemeText>
                        </View>
                    </View>
                    <ThemeText style={[styles.cardLine, { color: palette.textSecondary }]}>
                        {t("kugouLite.vipLine", { text: expireText })}
                    </ThemeText>
                                         {checkInRecord ? (
                        <ThemeText style={[styles.cardLine, { color: palette.textSecondary }]}>
                            {t("kugouLite.lastCheckIn", {
                                date: checkInRecord.date,
                                msg: checkInRecord.message || "—",
                            })}
                        </ThemeText>
                    ) : null}
                               <View style={styles.row}>
                        <Pressable
                            disabled={checking}
                            onPress={handleCheckIn}
                            style={[styles.secondaryBtn, { borderColor: palette.divider }]}>
                            {checking ? (
                                <ActivityIndicator size="small" color={palette.accent} />
                            ) : (
                                <ThemeText style={styles.secondaryText}>
                                    {t("kugouLite.checkIn")}
                                </ThemeText>
                            )}
                        </Pressable>
                        {loggedIn ? (
                            <Pressable
                                onPress={handleLogout}
                                style={[styles.secondaryBtn, { borderColor: palette.divider }]}>
                                <ThemeText style={styles.secondaryText}>
                                    {t("kugouLite.logout")}
                                </ThemeText>
                            </Pressable>
                        ) : null}
                    </View>
                </View>

                {!loggedIn ? (
                    <>
                        {/* 扫码登录 */}
                        <View style={[styles.card, { backgroundColor: palette.surfaceGlass }]}>
                            <ThemeText style={styles.sectionTitle}>
                                {t("kugouLite.qrTitle")}
                            </ThemeText>
                            {qrPhase === "idle" || qrPhase === "expired" ? (
                                <Pressable
                                    onPress={startQrLogin}
                                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}>
                                    <ThemeText style={styles.primaryText}>
                                        {qrPhase === "expired"
                                            ? t("kugouLite.qrRefresh")
                                            : t("kugouLite.qrStart")}
                                    </ThemeText>
                                </Pressable>
                            ) : null}
                            {qrPhase === "loading" ? (
                                <ActivityIndicator size="small" color={palette.accent} />
                            ) : null}
                            {qrPhase !== "idle" && qrPhase !== "loading" && qrPhase !== "expired" ? (
                                <View style={styles.qrBox}>
                                    <QRCode content={qrContent} size={Math.min(220, rpx(420))} />
                                    <ThemeText style={[styles.qrHint, { color: palette.textSecondary }]}>
                                        {qrPhase === "scan-confirm"
                                            ? t("kugouLite.qrConfirm")
                                            : t("kugouLite.qrScan")}
                                    </ThemeText>
                                    <Pressable onPress={cancelQr}>
                                        <ThemeText style={[styles.linkText, { color: palette.accent }]}>
                                            {t("kugouLite.cancel")}
                                        </ThemeText>
                                    </Pressable>
                                </View>
                            ) : null}
                            {qrPhase === "expired" ? (
                                <ThemeText style={[styles.cardLine, { color: palette.textSecondary }]}>
                                    {t("kugouLite.qrExpired")}
                                </ThemeText>
                            ) : null}
                        </View>

                        {/* 微信扫码登录 */}
                        <View style={[styles.card, { backgroundColor: palette.surfaceGlass }]}>
                            <ThemeText style={styles.sectionTitle}>
                                {t("kugouLite.wxTitle")}
                            </ThemeText>
                            {wxPhase === "idle" || wxPhase === "expired" ? (
                                <Pressable
                                    onPress={startWxLogin}
                                    style={[styles.primaryBtn, { backgroundColor: palette.accent }]}>
                                    <ThemeText style={styles.primaryText}>
                                        {wxPhase === "expired"
                                            ? t("kugouLite.wxRefresh")
                                            : t("kugouLite.wxStart")}
                                    </ThemeText>
                                </Pressable>
                            ) : null}
                            {wxPhase === "loading" ? (
                                <ActivityIndicator size="small" color={palette.accent} />
                            ) : null}
                            {wxPhase !== "idle" && wxPhase !== "loading" && wxPhase !== "expired" ? (
                                <View style={styles.qrBox}>
                                    <QRCode content={wxContent} size={Math.min(220, rpx(420))} />
                                    <ThemeText style={[styles.qrHint, { color: palette.textSecondary }]}>
                                        {wxPhase === "scan-confirm"
                                            ? t("kugouLite.wxConfirm")
                                            : t("kugouLite.wxScan")}
                                    </ThemeText>
                                    <Pressable onPress={cancelWx}>
                                        <ThemeText style={[styles.linkText, { color: palette.accent }]}>
                                            {t("kugouLite.cancel")}
                                        </ThemeText>
                                    </Pressable>
                                </View>
                            ) : null}
                            {wxPhase === "expired" ? (
                                <ThemeText style={[styles.cardLine, { color: palette.textSecondary }]}>
                                    {t("kugouLite.wxExpired")}
                                </ThemeText>
                            ) : null}
                        </View>

                        {/* 手机号登录 */}
                        <View style={[styles.card, { backgroundColor: palette.surfaceGlass }]}>
                            <ThemeText style={styles.sectionTitle}>
                                {t("kugouLite.smsTitle")}
                            </ThemeText>
                            <TextInput
                                value={mobile}
                                onChangeText={setMobile}
                                keyboardType="number-pad"
                                maxLength={11}
                                placeholder={t("kugouLite.mobilePlaceholder")}
                                placeholderTextColor={palette.textTertiary}
                                style={[styles.input, { color: palette.text, borderColor: palette.divider }]}
                            />
                            <View style={styles.row}>
                                <TextInput
                                    value={code}
                                    onChangeText={setCode}
                                    keyboardType="number-pad"
                                    maxLength={6}
                                    placeholder={t("kugouLite.codePlaceholder")}
                                    placeholderTextColor={palette.textTertiary}
                                    style={[styles.input, styles.codeInput, { color: palette.text, borderColor: palette.divider }]}
                                />
                                <Pressable
                                    disabled={busy || countdown > 0}
                                    onPress={handleSendCode}
                                    style={[styles.secondaryBtn, { borderColor: palette.divider, opacity: countdown > 0 ? 0.5 : 1 }]}>
                                    <ThemeText style={styles.secondaryText}>
                                        {countdown > 0
                                            ? t("kugouLite.resendIn", { sec: countdown })
                                            : codeSent
                                                ? t("kugouLite.resend")
                                                : t("kugouLite.sendCode")}
                                    </ThemeText>
                                </Pressable>
                            </View>
                            <Pressable
                                disabled={busy}
                                onPress={handleSmsLogin}
                                style={[styles.primaryBtn, { backgroundColor: palette.accent, opacity: busy ? 0.6 : 1 }]}>
                                {busy ? (
                                    <ActivityIndicator size="small" color="#fff" />
                                ) : (
                                    <ThemeText style={styles.primaryText}>
                                        {t("kugouLite.smsLogin")}
                                    </ThemeText>
                                )}
                            </Pressable>
                        </View>
                    </>
                ) : null}

                <ThemeText style={[styles.footer, { color: palette.textTertiary }]}>
                    {t("kugouLite.footer")}
                </ThemeText>
            </ScrollView>
            <HumanCheck
                visible={humanVisible}
                onCancel={() => setHumanVisible(false)}
                onPass={doSendCode}
            />
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        content: {
            paddingHorizontal: rpx(32),
            paddingBottom: rpx(60),
            gap: rpx(24),
            maxWidth: 900,
            width: "100%",
            alignSelf: "center",
        },
        card: {
            borderRadius: rpx(28),
            padding: rpx(28),
            gap: rpx(16),
        },
        cardHeader: {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
        },
        cardTitle: {
            fontSize: rpx(34),
            fontWeight: "600",
        },
        badge: {
            paddingHorizontal: rpx(16),
            paddingVertical: rpx(6),
            borderRadius: rpx(100),
        },
        badgeText: {
            fontSize: rpx(22),
        },
        cardLine: {
            fontSize: rpx(24),
            lineHeight: rpx(36),
        },
        sectionTitle: {
            fontSize: rpx(30),
            fontWeight: "600",
        },
        row: {
            flexDirection: "row",
            alignItems: "center",
            gap: rpx(16),
        },
        primaryBtn: {
            height: rpx(84),
            borderRadius: rpx(20),
            alignItems: "center",
            justifyContent: "center",
        },
        primaryText: {
            color: "#FFFFFF",
            fontSize: rpx(28),
            fontWeight: "600",
        },
        secondaryBtn: {
            flex: 1,
            height: rpx(76),
            borderRadius: rpx(18),
            borderWidth: StyleSheet.hairlineWidth,
            alignItems: "center",
            justifyContent: "center",
        },
        secondaryText: {
            fontSize: rpx(26),
        },
        qrBox: {
            alignItems: "center",
            gap: rpx(16),
        },
        qrHint: {
            fontSize: rpx(24),
        },
        linkText: {
            fontSize: rpx(24),
        },
        input: {
            height: rpx(84),
            borderRadius: rpx(18),
            borderWidth: StyleSheet.hairlineWidth,
            paddingHorizontal: rpx(20),
            fontSize: rpx(26),
        },
        codeInput: {
            flex: 1,
        },
        footer: {
            fontSize: rpx(22),
            lineHeight: rpx(34),
        },
    }),
);
