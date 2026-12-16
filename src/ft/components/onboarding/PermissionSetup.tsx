/**
 * 首启权限引导（全屏浮层）：一进 App 就把「存储 / 通知 / 后台保活 / 悬浮窗」四件事
 * 摆出来，每行一个按钮直达对应开关，用户不用自己去设置里找。
 *
 * 拒绝机制：
 *  - 行内按钮点过一次仍被拒 → 变成「去设置」，直接深链到该权限页；
 *  - 被拒的行会写明后果（没有通知 → 通知栏/锁屏控制不可用），不做强制；
 *  - 底部「稍后再说」随时可退，设置 → 权限设置 里能再进来；
 *  - 同一项 24 小时内不再自动打扰（频控在 openGate 里）。
 */

import ConceptBackground from '@ft/base/conceptBackground';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx from '@ft/utils/rpx';
import { useAtomValue } from 'jotai';
import React, { useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    AppState,
    Modal,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';

import { GATES, type GateId, probeGate } from '@/ft/core/gates';
import { useA11yInitialFocus } from '@/ft/hooks/useA11yInitialFocus';

import { dismissOnboarding, onboardingVisibleAtom } from './state';

type RowId = 'notification' | 'battery' | 'storage' | 'overlay';

const ROWS: Array<{ id: RowId; gate: GateId }> = [
    { id: 'storage', gate: 'storage' },
    { id: 'notification', gate: 'notification' },
    { id: 'battery', gate: 'battery' },
    { id: 'overlay', gate: 'overlay' },
];

export default function PermissionSetup() {
    const visible = useAtomValue(onboardingVisibleAtom);
    const { t } = useI18N();
    const palette = useConceptPalette();
    const [status, setStatus] = useState<Record<RowId, boolean>>({
        storage: false,
        notification: false,
        battery: false,
        overlay: false,
    });
    const [busy, setBusy] = useState<RowId | 'all' | null>(null);
    const [queue, setQueue] = useState<RowId[]>([]);

    const refresh = async () => {
        const next = { ...status };
        await Promise.all(
            ROWS.map(async row => {
                next[row.id] = (await probeGate(row.gate)) === 'ok';
            }),
        );
        // 状态对象整体替换，避免每次 probe 都触发多次渲染
        setStatus(cur => ({ ...cur, ...next }));
    };

    useEffect(() => {
        if (visible) {
            void refresh();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // 从系统设置/授权页回来：重新探测；若还在「一键开启」队列里就继续下一项
    useEffect(() => {
        if (!visible) {
            return;
        }
        const sub = AppState.addEventListener('change', next => {
            if (next !== 'active') {
                return;
            }
            void (async () => {
                const nextStatus = { ...status };
                await Promise.all(
                    ROWS.map(async row => {
                        nextStatus[row.id] = (await probeGate(row.gate)) === 'ok';
                    }),
                );
                setStatus(nextStatus);
                if (queue.length > 0) {
                    const remaining = queue.filter(id => !nextStatus[id]);
                    setQueue(remaining);
                    const head = remaining[0];
                    if (head) {
                        setBusy(head);
                        await GATES[ROWS.find(r => r.id === head)!.gate]
                            .run()
                            .catch(() => false);
                        setBusy(null);
                    }
                }
            })();
        });
        return () => sub.remove();
        // queue 每次变化都重订阅，保证闭环拿到最新队列
         
    }, [visible, queue, status]);

    const runOne = async (id: RowId) => {
        const gate = ROWS.find(r => r.id === id)!.gate;
        setBusy(id);
        await GATES[gate].run().catch(() => false);
        setBusy(null);
        setTimeout(() => {
            refresh().catch(() => undefined);
        }, 300);
    };

    // 一键开启：按「通知 → 后台保活 → 存储 → 悬浮窗」走；需要跳系统的项回来后自动续下一项
    const runAll = async () => {
        const pending = ROWS.filter(row => !status[row.id]).map(row => row.id);
        if (pending.length === 0) {
            dismissOnboarding();
            return;
        }
        setQueue(pending);
        const head = pending[0];
        if (!head) {
            return;
        }
        setBusy(head);
        await GATES[ROWS.find(r => r.id === head)!.gate].run().catch(() => false);
        setBusy(null);
        setTimeout(() => {
            refresh().catch(() => undefined);
        }, 300);
    };

    // 读屏焦点落到标题（Modal 打开不会自动移动焦点）；Hook 必须早于任何 early return
    const titleRef = useRef<React.ElementRef<typeof Text>>(null);
    useA11yInitialFocus(titleRef, visible);

    if (!visible) {
        return null;
    }

    const missingCount = ROWS.filter(row => !status[row.id]).length;

    return (
        <Modal
            visible
            animationType="fade"
            statusBarTranslucent
            onRequestClose={dismissOnboarding}>
            <View
                accessibilityViewIsModal
                style={[
                    styles.root,
                    { backgroundColor: palette.surface },
                ]}>
                <ConceptBackground ratio={0.42} />
                <VerticalSafeAreaView style={styles.flex1}>
                    <ScrollView
                        contentContainerStyle={styles.scroll}
                        showsVerticalScrollIndicator={false}>
                        <Text
                            ref={titleRef}
                            accessibilityRole="header"
                            style={[styles.title, { color: palette.text }]}>
                            {t('onboarding.title')}
                        </Text>
                        <Text
                            style={[
                                styles.subtitle,
                                { color: palette.textSecondary },
                            ]}>
                            {t('onboarding.subtitle')}
                        </Text>

                        <View style={styles.rows}>
                            {ROWS.map(row => {
                                const granted = status[row.id];
                                return (
                                    <View
                                        key={row.id}
                                        style={[
                                            styles.card,
                                            {
                                                backgroundColor:
                                                    palette.surfaceGlass,
                                                borderColor: palette.divider,
                                            },
                                        ]}>
                                        <View style={styles.cardText}>
                                            <Text
                                                style={[
                                                    styles.cardTitle,
                                                    { color: palette.text },
                                                ]}>
                                                {t(
                                                    `onboarding.${row.id}.title`,
                                                )}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.cardDesc,
                                                    {
                                                        color: granted
                                                            ? palette.success
                                                            : palette.textSecondary,
                                                    },
                                                ]}>
                                                {granted
                                                    ? t('onboarding.granted')
                                                    : t(
                                                          `onboarding.${row.id}.desc`,
                                                      )}
                                            </Text>
                                        </View>
                                        <Pressable hitSlop={8}
                                            disabled={granted || busy !== null}
                                            onPress={() => {
                                            runOne(row.id).catch(
                                                () => undefined,
                                            );
                                        }}
                                            style={({ pressed }) => [
                                                styles.pill,
                                                {
                                                    backgroundColor: granted
                                                        ? palette.accentSoft
                                                        : palette.accent,
                                                    opacity: pressed ? 0.75 : 1,
                                                },
                                            ]}>
                                            {busy === row.id ? (
                                                <ActivityIndicator size="small" />
                                            ) : (
                                                <Text
                                                    style={[
                                                        styles.pillText,
                                                        {
                                                            color: granted
                                                                ? palette.accentDeep
                                                                : palette.onAccent,
                                                        },
                                                    ]}>
                                                    {granted
                                                        ? t(
                                                              'onboarding.grantedShort',
                                                          )
                                                        : t(
                                                              'onboarding.enable',
                                                          )}
                                                </Text>
                                            )}
                                        </Pressable>
                                    </View>
                                );
                            })}
                        </View>

                        <Text
                            style={[
                                styles.note,
                                { color: palette.textTertiary },
                            ]}>
                            {t('onboarding.note')}
                        </Text>
                    </ScrollView>

                    <View
                        style={[
                            styles.footer,
                            { borderTopColor: palette.divider },
                        ]}>
                        <Pressable hitSlop={8}
                            onPress={dismissOnboarding}
                            style={({ pressed }) => [
                                styles.laterBtn,
                                { opacity: pressed ? 0.6 : 1 },
                            ]}>
                            <Text
                                style={[
                                    styles.laterText,
                                    { color: palette.textSecondary },
                                ]}>
                                {t('onboarding.later')}
                            </Text>
                        </Pressable>
                        <Pressable hitSlop={8}
                            onPress={() => {
                            runAll().catch(() => undefined);
                        }}
                            style={({ pressed }) => [
                                styles.mainBtn,
                                {
                                    backgroundColor: palette.accent,
                                    opacity: pressed ? 0.85 : 1,
                                },
                            ]}>
                            {busy === 'all' ? (
                                <ActivityIndicator size="small" />
                            ) : (
                                <Text
                                    style={[
                                        styles.mainText,
                                        { color: palette.onAccent },
                                    ]}>
                                    {missingCount > 1
                                        ? t('onboarding.enableAll', { count: missingCount })
                                        : t('onboarding.enableMissing')}
                                </Text>
                            )}
                        </Pressable>
                    </View>
                </VerticalSafeAreaView>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
    },
    flex1: {
        flex: 1,
    },
    scroll: {
        paddingHorizontal: rpx(36),
        paddingTop: rpx(72),
        paddingBottom: rpx(24),
    },
    title: {
        fontSize: rpx(44),
        fontWeight: '700',
        lineHeight: rpx(62),
    },
    subtitle: {
        fontSize: rpx(26),
        lineHeight: rpx(42),
        marginTop: rpx(16),
    },
    rows: {
        marginTop: rpx(40),
        gap: rpx(20),
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: rpx(24),
        borderWidth: StyleSheet.hairlineWidth,
        paddingHorizontal: rpx(28),
        paddingVertical: rpx(26),
    },
    cardText: {
        flex: 1,
        paddingRight: rpx(20),
    },
    cardTitle: {
        fontSize: rpx(30),
        fontWeight: '600',
    },
    cardDesc: {
        fontSize: rpx(23),
        lineHeight: rpx(34),
        marginTop: rpx(8),
    },
    pill: {
        minWidth: rpx(132),
        height: rpx(62),
        borderRadius: rpx(31),
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: rpx(22),
    },
    pillText: {
        fontSize: rpx(24),
        fontWeight: '600',
    },
    note: {
        fontSize: rpx(21),
        lineHeight: rpx(32),
        marginTop: rpx(28),
    },
    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingHorizontal: rpx(36),
        paddingTop: rpx(20),
        paddingBottom: rpx(16),
        gap: rpx(18),
    },
    laterBtn: {
        height: rpx(84),
        paddingHorizontal: rpx(18),
        justifyContent: 'center',
    },
    laterText: {
        fontSize: rpx(26),
    },
    mainBtn: {
        flex: 1,
        height: rpx(84),
        borderRadius: rpx(42),
        alignItems: 'center',
        justifyContent: 'center',
    },
    mainText: {
        fontSize: rpx(28),
        fontWeight: '600',
    },
});
