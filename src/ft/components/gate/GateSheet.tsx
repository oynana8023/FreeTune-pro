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
import React, { useRef, useState } from 'react';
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
    markGatePending,
} from '@/ft/core/gates';
import { useA11yInitialFocus } from '@/ft/hooks/useA11yInitialFocus';

export default function GateSheet() {
    const state = useAtomValue(gateStateAtom);
    const { t } = useI18N();
    const palette = useConceptPalette();
    const [busy, setBusy] = useState(false);
    // 读屏焦点落到标题：Modal 打开不会自动移动焦点，TalkBack 会停在原页面
    const titleRef = useRef<React.ElementRef<typeof Text>>(null);
    useA11yInitialFocus(titleRef, state !== null);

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
            return;
        }
        // 交给 GateHost 的 AppState 监听：用户从系统页回来时再复检这一条。
        // （原来的 1.5s 定时复检等不到人回来，系统页一停就是十几秒。）
        markGatePending(spec.id);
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
                    accessibilityViewIsModal
                    style={[
                        styles.card,
                        {
                            backgroundColor: palette.surface,
                            shadowColor: palette.shadow,
                        },
                    ]}>
                    <Text
                        ref={titleRef}
                        accessibilityRole="header"
                        style={[styles.title, { color: palette.text }]}>
                        {t(spec.titleKey)}
                    </Text>
                    <Text
                        style={[
                            styles.desc,
                            { color: palette.textSecondary },
                        ]}>
                        {t(spec.descKey)}
                    </Text>
                    <Pressable hitSlop={8}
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
                    <Pressable hitSlop={8}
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
