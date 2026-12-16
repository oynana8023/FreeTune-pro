/**
 * 用户须知 / 隐私声明（首次启动必须同意）
 *
 * 我们的定位是「空壳播放器」：不内置音源，不替用户判断内容合法性，不承担第三方音源带来的后果。
 * 因此首次使用前必须把「权限、数据、风险」三件事讲清楚，用户明示同意后才进主界面。
 * 版本号变化（条款有实质更新）会重新要求确认。
 */
import ConceptBackground from '@ft/base/conceptBackground';
import ThemeText from '@ft/base/themeText';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx from '@ft/utils/rpx';
import React, { useState } from 'react';
import {
    BackHandler,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { acceptConsent, declineConsent } from './state';

interface IProps {
    onDone: () => void;
}

export default function LegalConsent({ onDone }: IProps) {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const [checked, setChecked] = useState(false);

    const agree = () => {
        if (!checked) {
            return;
        }
        acceptConsent();
        onDone();
    };

    const refuse = () => {
        declineConsent();
        BackHandler.exitApp();
    };

    return (
        <SafeAreaView style={styles.wrapper} edges={['top', 'bottom']}>
            <ConceptBackground />
            <View style={styles.header}>
                <ThemeText style={styles.title}>{t('legal.title')}</ThemeText>
                <ThemeText style={[styles.subtitle, { color: palette.textSecondary }]}>
                    {t('legal.subtitle')}
                </ThemeText>
            </View>
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator>
                <Section title={t('legal.sectionDataTitle')} palette={palette}>
                    {t('legal.sectionData')}
                </Section>
                <Section title={t('legal.sectionPermissionTitle')} palette={palette}>
                    {t('legal.sectionPermission')}
                </Section>
                <Section title={t('legal.sectionSensitiveTitle')} palette={palette}>
                    {t('legal.sectionSensitive')}
                </Section>
                <Section title={t('legal.sectionSourceTitle')} palette={palette}>
                    {t('legal.sectionSource')}
                </Section>
                <Section title={t('legal.sectionRiskTitle')} palette={palette}>
                    {t('legal.sectionRisk')}
                </Section>
                <View style={[styles.noticeBox, { borderColor: palette.divider }]}>
                    <ThemeText style={[styles.notice, { color: palette.textSecondary }]}>
                        {t('legal.notice')}
                    </ThemeText>
                </View>
            </ScrollView>

            <View style={styles.footer}>
                <Pressable hitSlop={8}
                    style={styles.checkRow}
                    onPress={() => setChecked(v => !v)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}>
                    <View
                        style={[
                            styles.checkbox,
                            {
                                borderColor: checked ? palette.accent : palette.divider,
                                backgroundColor: checked ? palette.accent : 'transparent',
                            },
                        ]}>
                        {checked ? <ThemeText style={styles.checkMark}>✓</ThemeText> : null}
                    </View>
                    <ThemeText style={[styles.checkText, { color: palette.text }]}>
                        {t('legal.agreeCheck')}
                    </ThemeText>
                </Pressable>
                <View style={styles.actions}>
                    <Pressable hitSlop={8}
                        style={[styles.secondary, { borderColor: palette.divider }]}
                        onPress={refuse}>
                        <ThemeText style={{ color: palette.textSecondary }}>
                            {t('legal.refuse')}
                        </ThemeText>
                    </Pressable>
                    <Pressable hitSlop={8}
                        style={[
                            styles.primary,
                            { backgroundColor: palette.accent, opacity: checked ? 1 : 0.5 },
                        ]}
                        disabled={!checked}
                        onPress={agree}>
                        <ThemeText style={styles.primaryText}>{t('legal.agree')}</ThemeText>
                    </Pressable>
                </View>
            </View>
        </SafeAreaView>
    );
}

function Section({
    title,
    children,
    palette,
}: {
    title: string;
    children: string;
    palette: ReturnType<typeof useConceptPalette>;
}) {
    return (
        <View style={styles.section}>
            <ThemeText style={styles.sectionTitle}>{title}</ThemeText>
            <ThemeText style={[styles.sectionBody, { color: palette.textSecondary }]}>
                {children}
            </ThemeText>
        </View>
    );
}

const styles = StyleSheet.create({
    wrapper: { flex: 1 },
    header: {
        paddingHorizontal: rpx(40),
        paddingTop: rpx(28),
        paddingBottom: rpx(12),
        gap: rpx(8),
    },
    title: { fontSize: rpx(40), fontWeight: '700' },
    subtitle: { fontSize: rpx(24), lineHeight: rpx(36) },
    scroll: { flex: 1 },
    content: {
        paddingHorizontal: rpx(40),
        paddingBottom: rpx(24),
        gap: rpx(24),
    },
    section: { gap: rpx(10) },
    sectionTitle: { fontSize: rpx(28), fontWeight: '600' },
    sectionBody: { fontSize: rpx(24), lineHeight: rpx(40) },
    noticeBox: {
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: rpx(16),
        padding: rpx(20),
    },
    notice: { fontSize: rpx(22), lineHeight: rpx(34) },
    footer: {
        paddingHorizontal: rpx(40),
        paddingTop: rpx(16),
        paddingBottom: rpx(20),
        gap: rpx(18),
    },
    checkRow: { flexDirection: 'row', alignItems: 'center', gap: rpx(14) },
    checkbox: {
        width: rpx(36),
        height: rpx(36),
        borderRadius: rpx(10),
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    checkMark: { color: '#fff', fontSize: rpx(22) },
    checkText: { fontSize: rpx(24), flex: 1 },
    actions: { flexDirection: 'row', gap: rpx(16) },
    secondary: {
        flex: 1,
        height: rpx(88),
        borderRadius: rpx(18),
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primary: {
        flex: 1.6,
        height: rpx(88),
        borderRadius: rpx(18),
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryText: { color: '#fff', fontSize: rpx(28), fontWeight: '600' },
});
