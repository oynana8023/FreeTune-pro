/**
 * 闸门弹窗：一句人话 + 一句「点了会去哪」+ 一个直达按钮。
 * 视觉沿用项目的卡片色，不做自定义阴影与强对比，保证与现有页面一致。
 */
import useColors from '@ft/hooks/useColors';
import { useI18N } from '@ft/i18n';
import rpx from '@ft/utils/rpx';
import { useAtomValue } from 'jotai';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    Pressable,
    StyleSheet,
    Text,
    View,
} from 'react-native';


import {
    dismissGate,
    GATES,
    gateStateAtom,
    openGate,
    probeGate,
} from '@/ft/core/gates';

export default function GateSheet() {
    const state = useAtomValue(gateStateAtom);
    const { t } = useI18N();
    const colors = useColors();
    const [busy, setBusy] = useState(false);

    if (!state) {
        return null;
    }
    const spec = GATES[state.id];

    async function handleGo() {
        if (!spec || busy) {
            return;
        }
        setBusy(true);
        const sent = await spec.run().catch(() => false);
        setBusy(false);
        dismissGate();
        if (!sent) {
            // 送不出去（机型不支持该跳转）：直接把用户带到体检页，手工引导
            void import('./gateNavigate').then(m => m.openChecklistPage());
        }
        // 回来（AppState active）时由 GateHost 复检，这里只负责发出去
        setTimeout(() => {
            void probeGate(spec.id).then(status => {
                if (status === 'missing') {
                    void openGate(spec.id, 'still-missing', {
                        respectFrequency: false,
                    });
                }
            });
        }, 1500);
    }

    return (
        <Modal
            transparent
            visible
            animationType="fade"
            onRequestClose={dismissGate}>
            <View style={styles.backdrop}>
                <View
                    style={[styles.card, { backgroundColor: colors.card }]}>
                    <Text style={[styles.title, { color: colors.text }]}>
                        {t(spec.titleKey)}
                    </Text>
                    <Text
                        style={[styles.desc, { color: colors.textSecondary }]}>
                        {t(spec.descKey)}
                    </Text>
                    <View style={styles.actions}>
                        <Pressable
                            onPress={dismissGate}
                            style={({ pressed }) => [
                                styles.btn,
                                styles.secondary,
                                { opacity: pressed ? 0.6 : 1 },
                            ]}>
                            <Text
                                style={[
                                    styles.btnText,
                                    { color: colors.textSecondary },
                                ]}>
                                {t('gate.later')}
                            </Text>
                        </Pressable>
                        <Pressable
                            onPress={handleGo}
                            style={({ pressed }) => [
                                styles.btn,
                                {
                                    backgroundColor: colors.textHighlight,
                                    opacity: pressed ? 0.8 : 1,
                                },
                            ]}>
                            {busy ? (
                                <ActivityIndicator size="small" />
                            ) : (
                                <Text style={[styles.btnText, styles.primaryText]}>
                                    {t(spec.actionKey)}
                                </Text>
                            )}
                        </Pressable>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: rpx(48),
    },
    card: {
        width: '100%',
        maxWidth: rpx(660),
        borderRadius: rpx(28),
        paddingHorizontal: rpx(36),
        paddingTop: rpx(40),
        paddingBottom: rpx(28),
    },
    title: {
        fontSize: rpx(34),
        fontWeight: '600',
    },
    desc: {
        fontSize: rpx(26),
        lineHeight: rpx(40),
        marginTop: rpx(18),
    },
    actions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: rpx(32),
        gap: rpx(18),
    },
    btn: {
        minWidth: rpx(180),
        height: rpx(76),
        borderRadius: rpx(38),
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: rpx(32),
    },
    secondary: {
        backgroundColor: 'transparent',
    },
    btnText: {
        fontSize: rpx(28),
        fontWeight: '600',
    },
    primaryText: {
        color: '#ffffff',
    },
});
