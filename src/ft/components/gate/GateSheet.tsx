/**
 * 闸门弹窗：一句人话 + 一句「点了会去哪」+ 一个直达按钮。
 *
 * 视觉走暖阳设计系统：奶油白卡片、暖棕标题、杏橙主按钮、圆角胶囊，
 * 与首页/设置页同一套 token（旧的 colors.textHighlight 是半透明高亮色，
 * 白字叠上去几乎看不见，这里不再使用）。
 */
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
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
    const palette = useConceptPalette();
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
            void import('./gateNavigate').then(m => m.openChecklistPage());
        }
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
            <View
                style={[styles.backdrop, { backgroundColor: palette.scrim }]}>
                <View
                    style={[
                        styles.card,
                        {
                            backgroundColor: palette.surface,
                            shadowColor: palette.shadow,
                        },
                    ]}>
                    <Text style={[styles.title, { color: palette.text }]}>
                        {t(spec.titleKey)}
                    </Text>
                    <Text
                        style={[
                            styles.desc,
                            { color: palette.textSecondary },
                        ]}>
                        {t(spec.descKey)}
                    </Text>
                    <Pressable
                        onPress={handleGo}
                        disabled={busy}
                        style={({ pressed }) => [
                            styles.primary,
                            {
                                backgroundColor: palette.accent,
                                opacity: pressed ? 0.85 : 1,
                            },
                        ]}>
                        {busy ? (
                            <ActivityIndicator
                                size="small"
                                color={palette.onAccent}
                            />
                        ) : (
                            <Text
                                style={[
                                    styles.primaryText,
                                    { color: palette.onAccent },
                                ]}>
                                {t(spec.actionKey)}
                            </Text>
                        )}
                    </Pressable>
                    <Pressable
                        onPress={dismissGate}
                        style={({ pressed }) => [
                            styles.later,
                            { opacity: pressed ? 0.55 : 1 },
                        ]}>
                        <Text
                            style={[
                                styles.laterText,
                                { color: palette.textTertiary },
                            ]}>
                            {t('gate.later')}
                        </Text>
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: rpx(56),
    },
    card: {
        width: '100%',
        maxWidth: rpx(640),
        borderRadius: rpx(32),
        paddingHorizontal: rpx(40),
        paddingTop: rpx(44),
        paddingBottom: rpx(20),
        shadowOpacity: 0.18,
        shadowRadius: rpx(28),
        shadowOffset: { width: 0, height: rpx(10) },
        elevation: 10,
    },
    title: {
        fontSize: rpx(36),
        lineHeight: rpx(52),
        fontWeight: '700',
    },
    desc: {
        fontSize: rpx(28),
        lineHeight: rpx(46),
        marginTop: rpx(16),
    },
    primary: {
        height: rpx(88),
        borderRadius: rpx(44),
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: rpx(36),
    },
    primaryText: {
        fontSize: rpx(30),
        fontWeight: '700',
    },
    later: {
        height: rpx(80),
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: rpx(4),
    },
    laterText: {
        fontSize: rpx(26),
        fontWeight: '500',
    },
});
