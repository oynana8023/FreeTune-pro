/**
 * 通用插件账号页（扫码登录）
 *
 * 与酷狗专属页的区别：这里不认任何平台名/版本号，完全按「插件实现了哪些方法」决定能做什么。
 * 一个插件一份账号：QQ 插件登 QQ、网易云插件登网易云，互不覆盖（凭据按 platform 分存储）。
 * 插件没实现的方法，对应按钮直接不出现，而不是点了报「版本过旧」。
 */
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { getAuthProvider, pluginSupportsAuth } from '@ft/core/authProvider';
import { useI18N } from '@ft/i18n';
import { useParams } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput,
    View,
} from 'react-native';

import pluginManager, { useSortedPlugins } from '@/compat/pluginManager';
import { sessionLog } from '@/core/sessionLog';
import AccountLinkPanel from '@/ft/components/accountLinkPanel';
import PluginLoginQr from '@/ft/components/pluginLoginQr';
import { pushCredential } from '@/ft/core/accountLink';
import {
    pushCredentialToPlugin,
    clearAccount,
    readAccount,
    saveAccount,
} from '@/ft/core/pluginAccountStore';

type QrPhase = 'idle' | 'loading' | 'waiting' | 'scanned' | 'expired';

const POLL_INTERVAL = 2000;
const QR_TIMEOUT = 180_000;

export default function PluginAccount() {
    const { platform = '' } = useParams<'plugin-account'>();
    const { t } = useI18N();
    const palette = useConceptPalette();
    const plugins = useSortedPlugins();
    const plugin = plugins.find(item => item.platform === platform);

    const [phase, setPhase] = useState<QrPhase>('idle');
    const [content, setContent] = useState('');
    const [qrImage, setQrImage] = useState('');
    const [account, setAccount] = useState(() =>
        platform ? readAccount(platform) : null,
    );
    const [status, setStatus] = useState<{
        loggedIn: boolean;
        nickname?: string;
    }>({ loggedIn: false });
    const [checking, setChecking] = useState(false);
    const [wxPhase, setWxPhase] = useState<QrPhase>('idle');
    const [wxContent, setWxContent] = useState('');
    const [wxQrImage, setWxQrImage] = useState('');
    const wxStart = useRef(0);
    const wxTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const qrStartedAt = useRef(0);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const canQrLogin = pluginSupportsAuth(platform);

    /** 插件声明的用户变量里，像「凭据」的那些（cookie / token / sessdata…）→ 可手工导入 */
    const cookieVars = useMemo(() => {
        const vars = (plugin?.instance as any)?.userVariables as
            | Array<{ key?: string; name?: string; hint?: string }>
            | undefined;
        return (vars ?? []).filter(
            item =>
                Boolean(item?.key) &&
                /cookie|sessdata|token|auth|ticket|csrf/i.test(
                    String(item!.key),
                ),
        );
    }, [plugin]);

    const [cookieDraft, setCookieDraft] = useState<Record<string, string>>({});
    const [cookieLoaded, setCookieLoaded] = useState(false);

    useEffect(() => {
        if (!platform) {
            return;
        }
        try {
            const saved = pluginManager.getUserVariables(platform) ?? {};
            setCookieDraft(saved);
        } catch {
            setCookieDraft({});
        } finally {
            setCookieLoaded(true);
        }
    }, [platform]);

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

    const saveCookies = useCallback(() => {
        if (!cookieVars.length) {
            return;
        }
        const trimmed: Record<string, string> = {};
        for (const [key, value] of Object.entries(cookieDraft)) {
            if (typeof value === 'string' && value.trim()) {
                trimmed[key] = value.trim();
            }
        }
        try {
            pluginManager.setUserVariables(platform, {
                ...(pluginManager.getUserVariables(platform) ?? {}),
                ...trimmed,
            });
            Toast.success(
                trimmed[cookieVars[0]!.key!]
                    ? '已保存，返回列表后生效'
                    : '已清空该插件的凭据',
            );
            void refreshStatus();
        } catch (error) {
            Toast.warn(
                `保存失败：${String((error as Error)?.message ?? error)}`,
            );
        }
    }, [cookieDraft, cookieVars, platform, refreshStatus]);

    const poll = useCallback(
        async (key: string) => {
            const provider = getAuthProvider(platform);
            if (!provider) {
                stopPolling();
                setPhase('idle');
                return;
            }
            try {
                const result = await provider.qrPoll(key);
                if (result.status === 'success' && result.credential) {
                    stopPolling();
                    saveAccount(platform, result.credential);
                    // 登录凭据必须回到「发起登录的这个插件」；同平台手动勾选过的插件一并写
                    const extra = pushCredential(platform, result.credential);
                    pushCredentialToPlugin(platform);
                    const written = [platform, ...extra];
                    sessionLog.record(
                        'auth',
                        `登录成功 · 凭据已写入 ${written.join(
                            '、',
                        )} · 来源=${platform}`,
                    );
                    setAccount(readAccount(platform));
                    setPhase('idle');
                    setContent('');
                    Toast.success(
                        written.length > 1
                            ? `登录成功，已写入 ${written.length} 个插件`
                            : '登录成功',
                    );
                    await refreshStatus();
                    return;
                }
                if (result.status === 'expired' || result.status === 'failed') {
                    stopPolling();
                    setPhase('expired');
                    return;
                }
                setPhase(result.status === 'scanned' ? 'scanned' : 'waiting');
            } catch {
                // 网络抖动继续轮询
            }
            if (Date.now() - qrStartedAt.current > QR_TIMEOUT) {
                setPhase('expired');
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
            Toast.warn('当前插件没有提供扫码登录');
            return;
        }
        setPhase('loading');
        try {
            const ticket = await provider.qrCreate();
            // 文本链接与图片二维码分开存：图片形态交给 <Image> 渲染，不能再当文本编码
            setContent(ticket.content ?? '');
            setQrImage(ticket.qrImage ?? '');
            qrStartedAt.current = Date.now();
            setPhase('waiting');
            timer.current = setTimeout(() => poll(ticket.key), POLL_INTERVAL);
        } catch (error) {
            setPhase('idle');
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
        setContent('');
        setPhase('idle');
        Toast.success('已退出登录');
    }, [platform]);

    const rawPlugin = pluginManager.getByPlatform(platform);
    const rawMethods = rawPlugin?.ext as unknown as
        | Record<string, unknown>
        | undefined;
    // 存在性看声明集合；包装器恒存在，typeof 会把所有插件都当成能签到
    const canCheckIn = !!rawPlugin?.supportedMethods?.has('checkIn' as never);
    const checkInMethod = canCheckIn
        ? (rawMethods?.checkIn as (() => Promise<any>) | undefined)
        : undefined;

    const checkIn = useCallback(async () => {
        if (!checkInMethod) {
            return;
        }
        try {
            const result = (await checkInMethod()) ?? {};
            Toast.success(
                `签到完成${
                    result?.message ? ` · ${String(result.message)}` : ''
                }`,
            );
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
        typeof raw.loginWxCreate === 'function' &&
        typeof raw.loginWxPoll === 'function' &&
        typeof raw.loginByWx === 'function';

    const pollWx = useCallback(
        async (uuid: string) => {
            try {
                const state = (await raw.loginWxPoll(uuid)) ?? {};
                const code = Number(state.code);
                if (code === 405 && state.wxCode) {
                    stopPolling();
                    setWxPhase('loading');
                    try {
                        const result =
                            (await raw.loginByWx(state.wxCode)) ?? {};
                        const credential =
                            result.credential ?? JSON.stringify(result);
                        saveAccount(platform, String(credential));
                        const extra = pushCredential(
                            platform,
                            String(credential),
                        );
                        pushCredentialToPlugin(platform);
                        const written = [platform, ...extra];
                        sessionLog.record(
                            'auth',
                            `微信登录成功 · 凭据已写入 ${written.join(
                                '、',
                            )} · 来源=${platform}`,
                        );
                        setAccount(readAccount(platform));
                        setWxPhase('idle');
                        setWxContent('');
                        setWxQrImage('');
                        Toast.success(
                            written.length > 1
                                ? `登录成功，已写入 ${written.length} 个插件`
                                : '登录成功',
                        );
                        await refreshStatus();
                    } catch (error) {
                        Toast.warn(
                            `微信登录失败：${String(
                                (error as Error)?.message ?? error,
                            )}`,
                        );
                        setWxPhase('idle');
                    }
                    return;
                }
                if (code === 402) {
                    stopPolling();
                    setWxPhase('expired');
                    return;
                }
                setWxPhase(code === 404 ? 'scanned' : 'waiting');
            } catch {
                // 长轮询超时继续
            }
            if (Date.now() - wxStart.current > QR_TIMEOUT) {
                setWxPhase('expired');
                stopPolling();
                return;
            }
            wxTimer.current = setTimeout(() => pollWx(uuid), 1500);
        },
        [platform, refreshStatus, stopPolling, raw],
    );

    const startWx = useCallback(async () => {
        setWxPhase('loading');
        try {
            const ticket = (await raw.loginWxCreate()) ?? {};
            // 文本二维码与图片二维码任一存在即可
            if (!ticket.uuid || (!ticket.content && !ticket.qrImage)) {
                throw new Error('插件没有返回微信二维码');
            }
            setWxContent(ticket.content ? String(ticket.content) : '');
            setWxQrImage(ticket.qrImage ? String(ticket.qrImage) : '');
            wxStart.current = Date.now();
            setWxPhase('waiting');
            void pollWx(String(ticket.uuid));
        } catch (error) {
            setWxPhase('idle');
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
            {/* 设置页类页面：cookie 输入框在卡片底部，键盘弹起时用 padding 缩小视口，
                让 ScrollView 把焦点输入框滚到键盘上方（面板走 PanelBase 的位移方案）。 */}
            <KeyboardAvoidingView behavior="padding" style={style.scroll}>
                <ScrollView
                    style={style.scroll}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={style.scrollContent}
                >
                    <View
                        style={[
                            style.card,
                            { backgroundColor: palette.surface },
                        ]}
                    >
                        <ThemeText style={style.cardTitle}>
                            {loggedIn
                                ? `已登录${
                                      status.nickname
                                          ? ` · ${status.nickname}`
                                          : ''
                                  }`
                                : '未登录'}
                        </ThemeText>
                        {checking ? <ActivityIndicator size="small" /> : null}
                        <ThemeText style={style.cardHint}>
                            账号按插件分开保存：每个音源各登各的，互不覆盖。登录态只存本机。
                        </ThemeText>
                    </View>

                    {!canQrLogin ? (
                        <View
                            style={[
                                style.card,
                                { backgroundColor: palette.surface },
                            ]}
                        >
                            <ThemeText style={style.cardHint}>
                                {t('pluginAccount.noQrMethod')}
                            </ThemeText>
                        </View>
                    ) : (
                        <View
                            style={[
                                style.card,
                                { backgroundColor: palette.surface },
                            ]}
                        >
                            <ThemeText style={style.cardTitle}>
                                {t('pluginAccount.qrLogin')}
                            </ThemeText>
                            {content || qrImage ? (
                                <View style={style.qrBox}>
                                    <PluginLoginQr
                                        content={content}
                                        image={qrImage}
                                        size={rpx(360)}
                                        color={palette.text}
                                    />
                                </View>
                            ) : null}
                            <ThemeText style={style.cardHint}>
                                {t(`pluginAccount.qrPhase.${phase}` as const)}
                            </ThemeText>
                            <Pressable
                                hitSlop={8}
                                style={[
                                    style.button,
                                    { backgroundColor: palette.accent },
                                ]}
                                onPress={
                                    phase === 'loading' ? undefined : startLogin
                                }
                            >
                                {phase === 'loading' ? (
                                    <ActivityIndicator
                                        size="small"
                                        color={palette.onAccent}
                                    />
                                ) : (
                                    <ThemeText
                                        style={[
                                            style.buttonText,
                                            { color: palette.onAccent },
                                        ]}
                                    >
                                        {content
                                            ? t('pluginAccount.qrRefresh')
                                            : t('pluginAccount.qrCreate')}
                                    </ThemeText>
                                )}
                            </Pressable>
                        </View>
                    )}

                    {cookieVars.length ? (
                        <View
                            style={[
                                style.card,
                                { backgroundColor: palette.surface },
                            ]}
                        >
                            <ThemeText style={style.cardTitle}>
                                {t('pluginAccount.cookieTitle')}
                            </ThemeText>
                            <ThemeText style={style.cardHint}>
                                {t('pluginAccount.cookieHint')}
                            </ThemeText>
                            {cookieLoaded
                                ? cookieVars.map(item => (
                                      <TextInput
                                          key={item.key}
                                          style={[
                                              style.input,
                                              {
                                                  color: palette.text,
                                                  backgroundColor:
                                                      palette.surfaceMuted,
                                                  borderColor: palette.divider,
                                              },
                                          ]}
                                          value={cookieDraft[item.key!] ?? ''}
                                          onChangeText={text =>
                                              setCookieDraft(prev => ({
                                                  ...prev,
                                                  [item.key!]: text,
                                              }))
                                          }
                                          placeholder={
                                              item.name || item.hint || item.key
                                          }
                                          placeholderTextColor={
                                              palette.textTertiary
                                          }
                                          multiline
                                          autoCapitalize="none"
                                          autoCorrect={false}
                                          textAlignVertical="top"
                                      />
                                  ))
                                : null}
                            <Pressable
                                hitSlop={8}
                                style={[style.button, style.ghostButton]}
                                onPress={saveCookies}
                            >
                                <ThemeText style={style.ghostButtonText}>
                                    {t('pluginAccount.cookieSave')}
                                </ThemeText>
                            </Pressable>
                        </View>
                    ) : null}

                    {canWxLogin ? (
                        <View
                            style={[
                                style.card,
                                { backgroundColor: palette.surface },
                            ]}
                        >
                            <ThemeText style={style.cardTitle}>
                                {t('pluginAccount.wxLogin')}
                            </ThemeText>
                            {wxContent || wxQrImage ? (
                                <View style={style.qrBox}>
                                    <PluginLoginQr
                                        content={wxContent}
                                        image={wxQrImage}
                                        size={rpx(360)}
                                        color={palette.text}
                                    />
                                </View>
                            ) : null}
                            <ThemeText style={style.cardHint}>
                                {t(`pluginAccount.wxPhase.${wxPhase}` as const)}
                            </ThemeText>
                            <Pressable
                                hitSlop={8}
                                style={[style.button, style.ghostButton]}
                                onPress={
                                    wxPhase === 'loading' ? undefined : startWx
                                }
                            >
                                {wxPhase === 'loading' ? (
                                    <ActivityIndicator size="small" />
                                ) : (
                                    <ThemeText style={style.ghostButtonText}>
                                        {wxContent
                                            ? t('pluginAccount.wxRefresh')
                                            : t('pluginAccount.wxCreate')}
                                    </ThemeText>
                                )}
                            </Pressable>
                        </View>
                    ) : null}

                    {loggedIn ? (
                        <View
                            style={[
                                style.card,
                                { backgroundColor: palette.surface },
                            ]}
                        >
                            <ThemeText style={style.cardTitle}>
                                {t('pluginAccount.accountOps')}
                            </ThemeText>
                            {canCheckIn ? (
                                <Pressable
                                    hitSlop={8}
                                    style={[style.button, style.ghostButton]}
                                    onPress={checkIn}
                                >
                                    <ThemeText style={style.ghostButtonText}>
                                        {t('pluginAccount.checkIn')}
                                    </ThemeText>
                                </Pressable>
                            ) : null}
                            <Pressable
                                hitSlop={8}
                                style={[style.button, style.ghostButton]}
                                onPress={logout}
                            >
                                <ThemeText style={style.ghostButtonText}>
                                    {t('pluginAccount.logout')}
                                </ThemeText>
                            </Pressable>
                        </View>
                    ) : null}

                    <AccountLinkPanel
                        platform={platform}
                        onChanged={() => {
                            const saved = readAccount(platform);
                            if (saved) {
                                pushCredential(platform, saved.credential);
                                pushCredentialToPlugin(platform);
                            }
                        }}
                    />

                    <ThemeText style={style.footer}>
                        {
                            '想换一个音源登录：回设置页选对应插件的账号入口，各插件账号互相独立。'
                        }
                    </ThemeText>
                </ScrollView>
            </KeyboardAvoidingView>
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
            // 宽屏下限宽居中：登录卡片不再横穿整屏
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        card: {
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
            alignSelf: 'center',
            padding: rpx(16),
            backgroundColor: '#FFFFFF',
            borderRadius: rpx(12),
        },
        input: {
            minHeight: rpx(120),
            borderRadius: rpx(12),
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: 'rgba(0,0,0,0.18)',
            paddingHorizontal: rpx(16),
            paddingVertical: rpx(12),
            fontSize: rpx(24),
        },
        button: {
            height: rpx(88),
            borderRadius: rpx(44),
            alignItems: 'center',
            justifyContent: 'center',
        },
        buttonText: {
            fontSize: rpx(28),
        },
        ghostButton: {
            backgroundColor: 'transparent',
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: 'rgba(0,0,0,0.18)',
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
