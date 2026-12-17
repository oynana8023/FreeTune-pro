/**
 * 隐私与数据（设置 → 其他 → 隐私与数据）
 *
 * 把「存了什么、用来干什么、怎么清」摆在明面上：
 *  - 只列真实存在的本地数据，不写空话；
 *  - 每项都能单独清，另外给一个一键清除；
 *  - 短信验证码、手机号这类一次性敏感信息本来就不落盘，这里明确说明。
 */
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import Icon from '@ft/base/icon';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useCallback } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { sessionLog } from '@/core/sessionLog';
import { pushCookieToPlugin } from '@/ft/extensions/kugouLite';
import { clearCookie, readCookie } from '@/ft/extensions/kugouLite/api';

export default function Privacy() {
    const { t } = useI18N();
    const palette = useConceptPalette();

    const clearLogin = useCallback(() => {
        showDialog('SimpleDialog', {
            title: t('privacy.clearLogin'),
            content: t('privacy.clearLoginHint'),
            onOk: () => {
                clearCookie();
                pushCookieToPlugin();
                Toast.success(t('privacy.cleared'));
            },
        });
    }, [t]);

    const clearAll = useCallback(() => {
        showDialog('SimpleDialog', {
            title: t('privacy.clearAll'),
            content: t('privacy.clearAllHint'),
            onOk: () => {
                clearCookie();
                pushCookieToPlugin();
                sessionLog.clear('privacy.clearAll');
                Toast.success(t('privacy.cleared'));
            },
        });
    }, [t]);

    const hasLogin = Boolean(readCookie()?.token);

    const rows = [
        {
            icon: 'musical-note' as const,
            title: t('privacy.itemLogin'),
            desc: hasLogin
                ? t('privacy.itemLoginOn')
                : t('privacy.itemLoginOff'),
        },
        {
            icon: 'circle-stack' as const,
            title: t('privacy.itemPlaylist'),
            desc: t('privacy.itemPlaylistDesc'),
        },
        {
            icon: 'document-outline' as const,
            title: t('privacy.itemLog'),
            desc: t('privacy.itemLogDesc'),
        },
    ];

    return (
        <VerticalSafeAreaView>
            <StatusBar />
            <ConceptBackground />
            <AppBar>{t('privacy.title')}</AppBar>
            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
            >
                <View
                    style={[
                        styles.card,
                        { backgroundColor: palette.surfaceGlass },
                    ]}
                >
                    <ThemeText style={styles.sectionTitle}>
                        {t('privacy.storedTitle')}
                    </ThemeText>
                    {rows.map(row => (
                        <View key={row.title} style={styles.row}>
                            <View
                                style={[
                                    styles.iconBox,
                                    { backgroundColor: palette.accentSoft },
                                ]}
                            >
                                <Icon
                                    name={row.icon}
                                    size={18}
                                    color={palette.accent}
                                />
                            </View>
                            <View style={styles.rowText}>
                                <ThemeText style={styles.rowTitle}>
                                    {row.title}
                                </ThemeText>
                                <ThemeText
                                    style={[
                                        styles.rowDesc,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {row.desc}
                                </ThemeText>
                            </View>
                        </View>
                    ))}
                    <ThemeText
                        style={[styles.note, { color: palette.textTertiary }]}
                    >
                        {t('privacy.neverStored')}
                    </ThemeText>
                </View>

                <View
                    style={[
                        styles.card,
                        { backgroundColor: palette.surfaceGlass },
                    ]}
                >
                    <ThemeText style={styles.sectionTitle}>
                        {t('privacy.permissionTitle')}
                    </ThemeText>
                    <ThemeText
                        style={[styles.body, { color: palette.textSecondary }]}
                    >
                        {t('privacy.permissionBody')}
                    </ThemeText>
                </View>

                <View
                    style={[
                        styles.card,
                        { backgroundColor: palette.surfaceGlass },
                    ]}
                >
                    <ThemeText style={styles.sectionTitle}>
                        {t('privacy.clearTitle')}
                    </ThemeText>
                    <Pressable
                        hitSlop={8}
                        disabled={!hasLogin}
                        onPress={clearLogin}
                        style={[
                            styles.btn,
                            {
                                borderColor: palette.divider,
                                opacity: hasLogin ? 1 : 0.4,
                            },
                        ]}
                    >
                        <ThemeText style={styles.btnText}>
                            {t('privacy.clearLogin')}
                        </ThemeText>
                    </Pressable>
                    <Pressable
                        hitSlop={8}
                        onPress={clearAll}
                        style={[styles.btn, { borderColor: palette.divider }]}
                    >
                        <ThemeText
                            style={[styles.btnText, { color: palette.warn }]}
                        >
                            {t('privacy.clearAll')}
                        </ThemeText>
                    </Pressable>
                    <ThemeText
                        style={[styles.note, { color: palette.textTertiary }]}
                    >
                        {t('privacy.clearHint')}
                    </ThemeText>
                </View>
            </ScrollView>
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        content: {
            paddingHorizontal: rpx(32),
            paddingTop: rpx(24),
            paddingBottom: rpx(60),
            gap: rpx(20),
            maxWidth: MAX_CONTENT_WIDTH,
            width: '100%',
            alignSelf: 'center',
        },
        card: {
            borderRadius: rpx(24),
            padding: rpx(24),
            gap: rpx(16),
        },
        sectionTitle: { fontSize: rpx(30), fontWeight: '600' },
        row: { flexDirection: 'row', alignItems: 'flex-start', gap: rpx(16) },
        iconBox: {
            width: rpx(56),
            height: rpx(56),
            borderRadius: rpx(16),
            alignItems: 'center',
            justifyContent: 'center',
        },
        rowText: { flex: 1, gap: rpx(4) },
        rowTitle: { fontSize: rpx(26) },
        rowDesc: { fontSize: rpx(22), lineHeight: rpx(34) },
        note: { fontSize: rpx(21), lineHeight: rpx(32) },
        body: { fontSize: rpx(24), lineHeight: rpx(38) },
        btn: {
            height: rpx(80),
            borderRadius: rpx(16),
            borderWidth: StyleSheet.hairlineWidth,
            alignItems: 'center',
            justifyContent: 'center',
        },
        btnText: { fontSize: rpx(26) },
    }),
);
