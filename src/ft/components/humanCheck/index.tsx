/**
 * 人机验证（滑块拼合）
 *
 * 为什么自己做：短信验证码属于会被脚本刷的敏感动作，不能只靠图形码。
 * 这里做「把滑块拖到缺口」的本地校验：
 *   - 缺口位置每次随机；
 *   - 拖动时长太短（<500ms）判定非真人；
 *   - 松手位置必须落在缺口容差内。
 * 全部在本地完成，不上传任何数据，也不引入第三方验证 SDK。
 */
import ThemeText from '@ft/base/themeText';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx from '@ft/utils/rpx';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
    Modal,
    PanResponder,
    Pressable,
    StyleSheet,
    View,
    type LayoutChangeEvent,
} from 'react-native';

interface IProps {
    visible: boolean;
    onCancel: () => void;
    onPass: () => void;
}

const THUMB = rpx(88);
const TOLERANCE = 0.07;

export default function HumanCheck({ visible, onCancel, onPass }: IProps) {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const [trackWidth, setTrackWidth] = useState(0);
    const [progress, setProgress] = useState(0);
    const [passed, setPassed] = useState(false);
    const [failed, setFailed] = useState(false);
    const target = useRef(0.35 + Math.random() * 0.4);
    const startedAt = useRef(0);
    const progressRef = useRef(0);

    const reset = useCallback(() => {
        target.current = 0.35 + Math.random() * 0.4;
        progressRef.current = 0;
        setProgress(0);
        setPassed(false);
        setFailed(false);
    }, []);

    const finish = useCallback(() => {
        const delta = Math.abs(progressRef.current - target.current);
        const duration = Date.now() - startedAt.current;
        if (delta <= TOLERANCE && duration >= 500) {
            setPassed(true);
            setTimeout(onPass, 450);
        } else {
            setFailed(true);
            setTimeout(() => {
                reset();
            }, 700);
        }
    }, [onPass, reset]);

    const responder = useMemo(
        () =>
            PanResponder.create({
                onStartShouldSetPanResponder: () => !passed,
                onMoveShouldSetPanResponder: () => !passed,
                onPanResponderGrant: () => {
                    startedAt.current = Date.now();
                },
                onPanResponderMove: (_evt, gesture) => {
                    if (!trackWidth) {
                        return;
                    }
                    const usable = Math.max(trackWidth - THUMB, 1);
                    const next = Math.min(1, Math.max(0, gesture.dx / usable));
                    progressRef.current = next;
                    setProgress(next);
                },
                onPanResponderRelease: () => {
                    finish();
                },
                onPanResponderTerminate: () => {
                    finish();
                },
            }),
        [finish, passed, trackWidth],
    );

    const onLayout = (e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width);

    return (
        <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
            <View style={styles.mask}>
                <View style={[styles.card, { backgroundColor: palette.surface }]}>
                    <ThemeText style={styles.title}>{t('human.title')}</ThemeText>
                    <ThemeText style={[styles.hint, { color: palette.textSecondary }]}>
                        {failed
                            ? t('human.fail')
                            : passed
                              ? t('human.pass')
                              : t('human.hint')}
                    </ThemeText>

                    <View
                        style={[styles.track, { backgroundColor: palette.surfaceMuted }]}
                        onLayout={onLayout}>
                        <View
                            style={[
                                styles.gap,
                                {
                                    left: `${target.current * 100}%`,
                                    backgroundColor: palette.accentSoft,
                                },
                            ]}
                        />
                        <View
                            {...responder.panHandlers}
                            style={[
                                styles.thumb,
                                {
                                    backgroundColor: passed ? palette.success : palette.accent,
                                    transform: [{ translateX: progress * Math.max(trackWidth - THUMB, 0) }],
                                },
                            ]}>
                            <ThemeText style={styles.thumbText}>▶</ThemeText>
                        </View>
                    </View>

                    <Pressable hitSlop={8} onPress={onCancel} disabled={passed}>
                        <ThemeText style={[styles.cancel, { color: palette.textTertiary }]}>
                            {t('human.cancel')}
                        </ThemeText>
                    </Pressable>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    mask: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: rpx(60),
    },
    card: {
        width: '100%',
        maxWidth: 520,
        borderRadius: rpx(24),
        padding: rpx(28),
        gap: rpx(18),
    },
    title: { fontSize: rpx(30), fontWeight: '600' },
    hint: { fontSize: rpx(24), lineHeight: rpx(36) },
    track: {
        height: THUMB + rpx(16),
        borderRadius: rpx(16),
        justifyContent: 'center',
        overflow: 'hidden',
    },
    gap: {
        position: 'absolute',
        width: THUMB,
        height: THUMB,
        borderRadius: rpx(12),
        opacity: 0.9,
    },
    thumb: {
        width: THUMB,
        height: THUMB,
        borderRadius: rpx(12),
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: rpx(8),
    },
    thumbText: { color: '#fff', fontSize: rpx(26) },
    cancel: { fontSize: rpx(24), textAlign: 'center' },
});
