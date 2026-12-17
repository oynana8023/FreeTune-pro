/**
 * 酷狗音乐概念版账号页（扩展包安装后才出现在设置里）
 *
 * 三块：登录（酷狗扫码 / 微信扫码）、登录态与签到、退出登录。
 * 登录成功把 token 写进插件变量并做一次取链自检，确保“能登录”等于“真能播”。
 */
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';

import pluginManager from '@/compat/pluginManager';
import { sessionLog } from '@/core/sessionLog';
import AccountLinkPanel from '@/ft/components/accountLinkPanel';
import PluginLoginQr from '@/ft/components/pluginLoginQr';
import {
    EXTENSION_PLATFORM,
    pushCookieToPlugin,
    resolveInstalledPlatform,
} from '@/ft/extensions/kugouLite';
import {
    dailyCheckIn,
    fetchAccount,
    getAuthStatus,
    qrCapability,
    qrCreate,
    qrPoll,
    qrUnavailableText,
    wxLogin,
    wxQrCreate,
    wxQrPoll,
} from '@/ft/extensions/kugouLite/accountBridge';
import {
    clearCookie,
    lastCheckIn,
    readCookie,
    saveCookie,
} from '@/ft/extensions/kugouLite/api';

import type { AccountInfo, KugouCookie } from '@/ft/extensions/kugouLite/api';

type QrPhase = 'idle' | 'loading' | 'waiting' | 'scan-confirm' | 'expired';

const POLL_INTERVAL = 2000;
const QR_TIMEOUT = 180_000;

export default function KugouLiteAccount() {
    const { t } = useI18N();
    const palette = useConceptPalette();

    const [cookie, setCookie] = useState<KugouCookie | null>(readCookie());
    const [account, setAccount] = useState<AccountInfo | null>(null);
    const [checking, setChecking] = useState(false);

    const [qrPhase, setQrPhase] = useState<QrPhase>('idle');
    const [_qrKey, setQrKey] = useState('');
    const [qrContent, setQrContent] = useState('');
    const [qrImage, setQrImage] = useState('');
    const qrStartedAt = useRef(0);
    const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [wxPhase, setWxPhase] = useState<QrPhase>('idle');
    const [wxContent, setWxContent] = useState('');
    const wxStartedAt = useRef(0);
    const wxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const [checkInRecord, setCheckInRecord] = useState(lastCheckIn());

    const stopPolling = useCallback(() => {
        if (pollTimer.current) {
            clearTimeout(pollTimer.current);
            pollTimer.current = null;
        }
    }, []);

    const handleSyncAuth = useCallback(async () => {
        const pushed = pushCookieToPlugin();
        // 平台名走别名解析：装了 kg-lite 的用户以前在这里被误判成「插件版本过旧」
        const platform = resolveInstalledPlatform();
        const plugin = platform ? pluginManager.getByPlatform(platform) : null;
        if (!plugin) {
            Toast.warn('没找到已启用的酷狗插件，请到「插件管理」安装或启用');
            return;
        }
        // 登录态自检挂在扩展面（plugin.ext）：协议 methods 里没有这个方法，
        // 以前在这里判 methods.getAuthStatus 恒为 false，于是任何插件都报「不支持自检」。
        const ext = (
            plugin as {
                ext?: Record<string, (...args: unknown[]) => unknown> | null;
            } | null
        )?.ext;
        const implemented = typeof ext?.getAuthStatus === 'function';
        const declared = plugin.supportedMethods?.has('getAuthStatus') === true;
        if (!implemented) {
            sessionLog.record(
                'auth',
                `同步登录态失败 · ${
                    platform ?? '无平台'
                } · 原因=插件未实现 getAuthStatus（扩展方法缺失），declared=${String(
                    declared,
                )} · 修法=换用实现了该方法的插件版本，或让插件补上该方法`,
            );
            Toast.warn(
                `插件没有「登录态自检」接口（getAuthStatus 未实现）：登录态已写给它，但没法回读校验。请换用新版插件，或直接点重试播放`,
            );
            return;
        }
        try {
            const status = (await (
                ext!.getAuthStatus as () => Promise<unknown>
            )()) as
                | {
                      hasToken?: boolean;
                      tokenLength?: number;
                      source?: string;
                      userid?: string;
                      useridMissing?: boolean;
                      mid?: string;
                  }
                | undefined;
            const local = readCookie();
            if (status?.hasToken && status.useridMissing) {
                // token 到了插件，但 userid 是 0：网关按「token 与 userid 必须配对」校验，一律 51002
                sessionLog.record(
                    'auth',
                    `同步登录态部分成功 · token=${String(
                        status.tokenLength ?? 0,
                    )} 位，但 userid=0（插件缺 userid） · 本地 userid=${
                        local?.userid ?? '-'
                    } · 修法=退出登录后重新扫码；或把音源插件更新到 3.4.2（会用 token 补 userid）`,
                );
                Toast.warn(
                    'token 已经送到插件，但缺 userid：服务端会判 51002。请点「退出登录」后重新扫码；或到插件管理把酷狗音源更新到 3.4.2',
                );
            } else if (status?.hasToken) {
                sessionLog.record(
                    'auth',
                    `同步登录态成功 · 来源=${
                        status.source ?? 'env'
                    } · token=${String(
                        status.tokenLength ?? 0,
                    )} 位 · 本地 userid=${local?.userid ?? '-'} 插件 userid=${
                        status.userid ?? '-'
                    }`,
                );
                Toast.success(
                    `登录态已同步到 ${pushed.length} 个插件（token ${status.tokenLength} 位）`,
                );
            } else if (local?.token) {
                sessionLog.record(
                    'auth',
                    `同步登录态失败 · 原因=插件读到的 cookie 里没有 token（推送未生效或插件缓存了空值） · 本地 token=${local.token.length} 位 · 修法=重启 App 让插件重新取环境变量，再点同步`,
                );
                // 本地有 token，插件却读不到：这是推送链路的问题，不是「没登录」
                Toast.warn(
                    '本地有登录态但插件没读到，请重启 App 后再点同步；仍不行则重新扫码',
                );
            } else {
                Toast.warn('本地没有登录态，请先扫码登录');
            }
        } catch {
            Toast.warn('同步失败，请重试');
        }
    }, []);

    const finishLogin = useCallback(
        async (
            token: string,
            userid: string,
            device?: { dfid?: string; mid?: string },
        ) => {
            // dfid/mid 必须跟着 token 一起存：token 是绑设备的，换一套设备号就 51002
            saveCookie({
                token,
                userid,
                ...(device?.dfid ? { dfid: device.dfid } : {}),
                ...(device?.mid ? { mid: device.mid } : {}),
                expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
            });
            const pushed = pushCookieToPlugin();
            sessionLog.record(
                'auth',
                `登录成功写入插件变量 · ${
                    pushed.length ? pushed.join('、') : '没有可写的插件'
                } · token=${token.length} 位 · dfid=${
                    device?.dfid ?? '缺失'
                } · mid=${device?.mid ?? '缺失'}`,
            );
            setCookie(readCookie());
            setQrPhase('idle');
            setQrContent('');
            setQrImage('');
            Toast.success(t('kugouLite.loginSuccess'));
            try {
                // 自检换成「插件到底收到 token 没有」：内置那套取链自检已经删掉，
                // 这里若失败就是推送链路的问题，提示也更有指向性
                const status = await getAuthStatus();
                if (!status.hasToken) {
                    Toast.warn('插件还没收到登录态，请点一次「同步登录态」');
                }
                const info = await fetchAccount();
                // 扫码只回 token 时 userid 会落成 0，网关随即判 51002：拿账号信息里的真实 userid 补上再推一次
                if (
                    info?.userid &&
                    String(info.userid) !== '0' &&
                    String(readCookie()?.userid ?? '') === '0'
                ) {
                    saveCookie({
                        ...(readCookie() as KugouCookie),
                        userid: String(info.userid),
                    });
                    pushCookieToPlugin();
                    setCookie(readCookie());
                    sessionLog.record(
                        'auth',
                        `登录后补 userid 成功 · userid=${info.userid} · 已重新推给插件`,
                    );
                }
                setAccount(info);
            } catch (error) {
                // 没装插件/版本过旧：这里给明确原因，不吞掉
                Toast.warn((error as Error).message);
            }
            try {
                const record = await dailyCheckIn();
                setCheckInRecord(record);
                if (record.ok) {
                    Toast.success(
                        t('kugouLite.checkInDone', { msg: record.message }),
                    );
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
                // 能力判定与扫码创建走同一条解析（酷狗家族限定），不再用「任意登录插件」兜底
                const state = await qrPoll(key);
                if (state.status === 'success' && state.credential) {
                    stopPolling();
                    const credential = JSON.parse(state.credential) as {
                        token?: string;
                        userid?: string;
                        dfid?: string;
                        mid?: string;
                    };
                    await finishLogin(
                        credential.token ?? '',
                        credential.userid || '0',
                        { dfid: credential.dfid, mid: credential.mid },
                    );
                    return;
                }
                if (state.status === 'expired') {
                    setQrPhase('expired');
                    stopPolling();
                    return;
                }
                setQrPhase(
                    state.status === 'scanned' ? 'scan-confirm' : 'waiting',
                );
            } catch {
                // 网络抖动继续轮询
            }
            if (Date.now() - qrStartedAt.current > QR_TIMEOUT) {
                setQrPhase('expired');
                stopPolling();
                return;
            }
            pollTimer.current = setTimeout(() => pollQr(key), POLL_INTERVAL);
        },
        [finishLogin, stopPolling],
    );

    const startQrLogin = useCallback(async () => {
        setQrPhase('loading');
        try {
            const capability = qrCapability();
            if (capability.state !== 'ready') {
                setQrPhase('idle');
                Toast.warn(
                    qrUnavailableText(capability.state, capability.platform),
                );
                return;
            }
            const ticket = await qrCreate();
            setQrKey(ticket.key);
            setQrContent(ticket.content);
            setQrImage(ticket.image);
            qrStartedAt.current = Date.now();
            setQrPhase('waiting');
            pollQr(ticket.key);
        } catch (error) {
            setQrPhase('idle');
            Toast.warn((error as Error).message);
        }
    }, [pollQr]);

    const cancelQr = useCallback(() => {
        stopPolling();
        setQrPhase('idle');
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
                    setWxPhase('loading');
                    try {
                        const result = await wxLogin(state.wxCode);
                        await finishLogin(result.token, result.userid, {
                            dfid: result.dfid,
                            mid: result.mid,
                        });
                    } catch (error) {
                        Toast.warn((error as Error).message);
                    } finally {
                        setWxPhase('idle');
                    }
                    return;
                }
                if (state.code === 402) {
                    setWxPhase('expired');
                    stopWxPoll();
                    return;
                }
                setWxPhase(state.code === 404 ? 'scan-confirm' : 'waiting');
            } catch {
                // 长轮询偶尔超时，继续下一轮
            }
            if (Date.now() - wxStartedAt.current > QR_TIMEOUT) {
                setWxPhase('expired');
                stopWxPoll();
                return;
            }
            wxTimer.current = setTimeout(() => pollWx(uuid), 1500);
        },
        [finishLogin, stopWxPoll],
    );

    const startWxLogin = useCallback(async () => {
        setWxPhase('loading');
        try {
            const { uuid, content } = await wxQrCreate();
            setWxContent(content);
            wxStartedAt.current = Date.now();
            setWxPhase('waiting');
            pollWx(uuid);
        } catch (error) {
            setWxPhase('idle');
            Toast.warn((error as Error).message);
        }
    }, [pollWx]);

    const cancelWx = useCallback(() => {
        stopWxPoll();
        setWxPhase('idle');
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

    const handleCheckIn = useCallback(async () => {
        // 签到接口对登录态最敏感：先确认插件拿到最新 cookie，再请求
        pushCookieToPlugin();
        setChecking(true);
        try {
            const record = await dailyCheckIn(true);
            setCheckInRecord(record);
            if (record.ok) {
                Toast.success(
                    t('kugouLite.checkInDone', { msg: record.message }),
                );
            } else if (/51002|没同步/.test(record.message ?? '')) {
                // 51002 = 服务端认为请求与登录设备不是同一台：不是「没登录」，是「推过去的那套设备号不对」
                sessionLog.record(
                    'auth',
                    `签到失败 · 原因=登录态没送达插件或设备号与登录时不一致（51002） · 插件原文=${
                        record.message ?? ''
                    } · 修法=账号页点「同步登录态」→ 重启 App → 重新扫码`,
                );
                Toast.warn(
                    '签到失败：登录态没送到插件，或插件用的设备号与登录时不一致（51002）。请点「同步登录态」，重启 App 后再签；仍不行就把音源插件更新到 3.4.2（会用 token 补 userid），再不行重新扫码',
                );
            } else {
                sessionLog.record(
                    'auth',
                    `签到失败 · 插件原文=${
                        record.message ?? '无'
                    } · 修法=稍后重试；连续失败请在日志页导出`,
                );
                Toast.warn(record.message || t('kugouLite.checkInFail'));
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
        Toast.success(t('kugouLite.logoutDone'));
    }, [t]);

    const loggedIn = Boolean(cookie?.token);
    const expireText = account?.vipEndTime
        ? new Date(account.vipEndTime * 1000).toLocaleDateString()
        : t('kugouLite.vipUnknown');

    return (
        <VerticalSafeAreaView>
            <StatusBar />
            <ConceptBackground />
            <AppBar>{t('kugouLite.title')}</AppBar>
            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* 状态卡 */}
                <View
                    style={[
                        styles.card,
                        { backgroundColor: palette.surfaceGlass },
                    ]}
                >
                    <View style={styles.cardHeader}>
                        <ThemeText style={styles.cardTitle}>
                            {loggedIn
                                ? account?.nickname || t('kugouLite.loggedIn')
                                : t('kugouLite.notLoggedIn')}
                        </ThemeText>
                        <View
                            style={[
                                styles.badge,
                                {
                                    backgroundColor: loggedIn
                                        ? palette.accentSoft
                                        : palette.surface,
                                },
                            ]}
                        >
                            <ThemeText style={styles.badgeText}>
                                {loggedIn
                                    ? t('kugouLite.badgeOk')
                                    : t('kugouLite.badgeIdle')}
                            </ThemeText>
                        </View>
                    </View>
                    <ThemeText
                        style={[
                            styles.cardLine,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {t('kugouLite.vipLine', { text: expireText })}
                    </ThemeText>
                    {checkInRecord ? (
                        <ThemeText
                            style={[
                                styles.cardLine,
                                { color: palette.textSecondary },
                            ]}
                        >
                            {t('kugouLite.lastCheckIn', {
                                date: checkInRecord.date,
                                msg: checkInRecord.message || '—',
                            })}
                        </ThemeText>
                    ) : null}
                    <View style={styles.row}>
                        <Pressable
                            hitSlop={8}
                            disabled={checking}
                            onPress={handleCheckIn}
                            style={[
                                styles.secondaryBtn,
                                { borderColor: palette.divider },
                            ]}
                        >
                            {checking ? (
                                <ActivityIndicator
                                    size="small"
                                    color={palette.accent}
                                />
                            ) : (
                                <ThemeText style={styles.secondaryText}>
                                    {t('kugouLite.checkIn')}
                                </ThemeText>
                            )}
                        </Pressable>
                        {loggedIn ? (
                            <Pressable
                                hitSlop={8}
                                onPress={handleSyncAuth}
                                style={[
                                    styles.secondaryBtn,
                                    { borderColor: palette.divider },
                                ]}
                            >
                                <ThemeText style={styles.secondaryText}>
                                    同步登录态
                                </ThemeText>
                            </Pressable>
                        ) : null}
                        {loggedIn ? (
                            <Pressable
                                hitSlop={8}
                                onPress={handleLogout}
                                style={[
                                    styles.secondaryBtn,
                                    { borderColor: palette.divider },
                                ]}
                            >
                                <ThemeText style={styles.secondaryText}>
                                    {t('kugouLite.logout')}
                                </ThemeText>
                            </Pressable>
                        ) : null}
                    </View>
                    {/* 同平台装了多份插件时，让用户决定这份登录态还给谁 */}
                    <AccountLinkPanel
                        platform={
                            resolveInstalledPlatform() ?? EXTENSION_PLATFORM
                        }
                        onChanged={() => {
                            pushCookieToPlugin();
                        }}
                    />
                </View>

                {!loggedIn ? (
                    <>
                        {/* 扫码登录 */}
                        <View
                            style={[
                                styles.card,
                                { backgroundColor: palette.surfaceGlass },
                            ]}
                        >
                            <ThemeText style={styles.sectionTitle}>
                                {t('kugouLite.qrTitle')}
                            </ThemeText>
                            {qrPhase === 'idle' || qrPhase === 'expired' ? (
                                <Pressable
                                    hitSlop={8}
                                    onPress={startQrLogin}
                                    style={[
                                        styles.primaryBtn,
                                        { backgroundColor: palette.accent },
                                    ]}
                                >
                                    <ThemeText style={styles.primaryText}>
                                        {qrPhase === 'expired'
                                            ? t('kugouLite.qrRefresh')
                                            : t('kugouLite.qrStart')}
                                    </ThemeText>
                                </Pressable>
                            ) : null}
                            {qrPhase === 'loading' ? (
                                <ActivityIndicator
                                    size="small"
                                    color={palette.accent}
                                />
                            ) : null}
                            {qrPhase !== 'idle' &&
                            qrPhase !== 'loading' &&
                            qrPhase !== 'expired' ? (
                                <View style={styles.qrBox}>
                                    <PluginLoginQr
                                        content={qrContent}
                                        image={qrImage}
                                        size={Math.min(220, rpx(420))}
                                        color={palette.text}
                                    />
                                    <ThemeText
                                        style={[
                                            styles.qrHint,
                                            { color: palette.textSecondary },
                                        ]}
                                    >
                                        {qrPhase === 'scan-confirm'
                                            ? t('kugouLite.qrConfirm')
                                            : t('kugouLite.qrScan')}
                                    </ThemeText>
                                    <Pressable hitSlop={8} onPress={cancelQr}>
                                        <ThemeText
                                            style={[
                                                styles.linkText,
                                                { color: palette.accent },
                                            ]}
                                        >
                                            {t('kugouLite.cancel')}
                                        </ThemeText>
                                    </Pressable>
                                </View>
                            ) : null}
                            {qrPhase === 'expired' ? (
                                <ThemeText
                                    style={[
                                        styles.cardLine,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {t('kugouLite.qrExpired')}
                                </ThemeText>
                            ) : null}
                        </View>

                        {/* 微信扫码登录 */}
                        <View
                            style={[
                                styles.card,
                                { backgroundColor: palette.surfaceGlass },
                            ]}
                        >
                            <ThemeText style={styles.sectionTitle}>
                                {t('kugouLite.wxTitle')}
                            </ThemeText>
                            {wxPhase === 'idle' || wxPhase === 'expired' ? (
                                <Pressable
                                    hitSlop={8}
                                    onPress={startWxLogin}
                                    style={[
                                        styles.primaryBtn,
                                        { backgroundColor: palette.accent },
                                    ]}
                                >
                                    <ThemeText style={styles.primaryText}>
                                        {wxPhase === 'expired'
                                            ? t('kugouLite.wxRefresh')
                                            : t('kugouLite.wxStart')}
                                    </ThemeText>
                                </Pressable>
                            ) : null}
                            {wxPhase === 'loading' ? (
                                <ActivityIndicator
                                    size="small"
                                    color={palette.accent}
                                />
                            ) : null}
                            {wxPhase !== 'idle' &&
                            wxPhase !== 'loading' &&
                            wxPhase !== 'expired' ? (
                                <View style={styles.qrBox}>
                                    <PluginLoginQr
                                        content={wxContent}
                                        size={Math.min(220, rpx(420))}
                                    />
                                    <ThemeText
                                        style={[
                                            styles.qrHint,
                                            { color: palette.textSecondary },
                                        ]}
                                    >
                                        {wxPhase === 'scan-confirm'
                                            ? t('kugouLite.wxConfirm')
                                            : t('kugouLite.wxScan')}
                                    </ThemeText>
                                    <Pressable hitSlop={8} onPress={cancelWx}>
                                        <ThemeText
                                            style={[
                                                styles.linkText,
                                                { color: palette.accent },
                                            ]}
                                        >
                                            {t('kugouLite.cancel')}
                                        </ThemeText>
                                    </Pressable>
                                </View>
                            ) : null}
                            {wxPhase === 'expired' ? (
                                <ThemeText
                                    style={[
                                        styles.cardLine,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {t('kugouLite.wxExpired')}
                                </ThemeText>
                            ) : null}
                        </View>
                    </>
                ) : null}

                <ThemeText
                    style={[styles.footer, { color: palette.textTertiary }]}
                >
                    {t('kugouLite.footer')}
                </ThemeText>
            </ScrollView>
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        content: {
            paddingHorizontal: rpx(32),
            paddingBottom: rpx(60),
            gap: rpx(24),
            maxWidth: MAX_CONTENT_WIDTH,
            width: '100%',
            alignSelf: 'center',
        },
        card: {
            borderRadius: rpx(28),
            padding: rpx(28),
            gap: rpx(16),
        },
        cardHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        cardTitle: {
            fontSize: rpx(34),
            fontWeight: '600',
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
            fontWeight: '600',
        },
        row: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: rpx(16),
        },
        primaryBtn: {
            height: rpx(84),
            borderRadius: rpx(20),
            alignItems: 'center',
            justifyContent: 'center',
        },
        primaryText: {
            color: '#FFFFFF',
            fontSize: rpx(28),
            fontWeight: '600',
        },
        secondaryBtn: {
            flex: 1,
            height: rpx(76),
            borderRadius: rpx(18),
            borderWidth: StyleSheet.hairlineWidth,
            alignItems: 'center',
            justifyContent: 'center',
        },
        secondaryText: {
            fontSize: rpx(26),
        },
        qrBox: {
            alignItems: 'center',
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
