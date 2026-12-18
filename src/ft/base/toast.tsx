import Text from '@ft/base/appText';
import Icon from '@ft/base/icon';
import { timingConfig } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { fontSizeConst } from '@ft/tokens/uiConst';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { GlobalState } from '@ft/utils/stateMapper';
import { nanoid } from 'nanoid';
import React, { useCallback, useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
    Directions,
    Gesture,
    GestureDetector,
} from 'react-native-gesture-handler';
import Animated, {
    cancelAnimation,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withTiming,
} from 'react-native-reanimated';

export interface IToastConfig {
    /** 类型 */
    type: 'success' | 'warn';
    /** 消息内容 */
    message?: string;
    /** 行动点 */
    actionText?: string;
    /** 行动点按钮行为 */
    onActionClick?: () => void;
    /** 展示时间 */
    duration?: number;
}

type IToastConfigInner = IToastConfig & {
    id: string;
};

const toastQueue: IToastConfigInner[] = [];

const fixedTop = rpx(250);

const activeToastStore = new GlobalState<IToastConfigInner | null>(null);

const typeConfig = {
    success: {
        name: 'check-circle',
        colorKey: 'success' as const,
    },
    warn: {
        name: 'exclamation-circle',
        colorKey: 'warn' as const,
    },
} as const;

export function ToastBaseComponent() {
    const activeToast = activeToastStore.useValue();
    const palette = useConceptPalette();

    const toastAnim = useSharedValue(0);

    const setNextToast = useCallback(() => {
        activeToastStore.setValue(toastQueue.shift() || null);
    }, []);

    useEffect(() => {
        if (activeToast) {
            toastAnim.value = withTiming(1, timingConfig.animationSlow, () => {
                toastAnim.value = withDelay(
                    activeToast.duration || 1200,
                    withTiming(0, timingConfig.animationSlow, finished => {
                        if (finished) {
                            runOnJS(setNextToast)();
                        }
                    }),
                );
            });
        }
        // setNextToast / toastAnim 均为稳定引用，加入依赖不改变触发时机
    }, [activeToast, setNextToast, toastAnim]);

    function removeCurrentToast() {
        if (toastAnim.value === 1) {
            cancelAnimation(toastAnim);
            toastAnim.value = withTiming(
                0,
                timingConfig.animationSlow,
                finished => {
                    if (finished) {
                        runOnJS(setNextToast)();
                    }
                },
            );
        }
    }

    const flingGesture = Gesture.Fling()
        .direction(Directions.UP)
        .onEnd(() => {
            removeCurrentToast();
        })
        .runOnJS(true);

    const toastAnimStyle = useAnimatedStyle(() => {
        return {
            transform: [
                {
                    translateY: (toastAnim.value - 1) * fixedTop,
                },
            ],
            opacity: toastAnim.value,
        };
    });

    return activeToast ? (
        <GestureDetector gesture={flingGesture}>
            <View style={styles.container}>
                <Animated.View
                    style={[
                        styles.contentContainer,
                        {
                            // 白底浮在奶油白页面上只有 1.03:1，等于没有边界；
                            // 改成半透明玻璃卡片 + 发丝描边 + 更实的阴影，两套主题都立得住
                            backgroundColor: palette.surfaceGlass,
                            borderColor: palette.divider,
                            shadowColor: palette.shadow,
                        },
                        toastAnimStyle,
                    ]}
                >
                    <Icon
                        size={fontSizeConst.appbar}
                        name={typeConfig[activeToast.type].name}
                        color={palette[typeConfig[activeToast.type].colorKey]}
                    />
                    <Text
                        numberOfLines={3}
                        style={[styles.text, { color: palette.text }]}
                    >
                        {activeToast.message}
                    </Text>
                    {activeToast.actionText && activeToast.onActionClick ? (
                        <Pressable
                            hitSlop={8}
                            style={({ pressed }) => [
                                styles.actionTextContainer,
                                { backgroundColor: palette.accent },
                                { opacity: pressed ? 0.7 : 1 },
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={activeToast.actionText}
                            onPress={activeToast.onActionClick}
                        >
                            <Text
                                style={[
                                    styles.actionText,
                                    { color: palette.onAccent },
                                ]}
                                numberOfLines={1}
                            >
                                {activeToast.actionText}
                            </Text>
                        </Pressable>
                    ) : null}
                </Animated.View>
            </View>
        </GestureDetector>
    ) : null;
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            position: 'absolute',
            top: rpx(128),
            width: '100%',
            alignItems: 'center',
            zIndex: 20000,
            paddingHorizontal: rpx(24),
        },
        contentContainer: {
            // 宽度改成「受容器约束、上限 688 设计稿宽」：横屏时不会因为 rpx 基准变短
            // 被压到 330dp 把长文案挤爆；高度也改成 minHeight 自适应，允许两行。
            width: '100%',
            maxWidth: rpx(688),
            minHeight: rpx(96),
            borderRadius: rpx(24),
            borderWidth: StyleSheet.hairlineWidth,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: rpx(24),
            paddingVertical: rpx(16),
            shadowOffset: {
                width: 0,
                height: rpx(6),
            },
            shadowOpacity: 0.16,
            shadowRadius: rpx(18),

            elevation: 8,
        },
        text: {
            fontSize: fontSizeConst.content,
            includeFontPadding: false,
            flex: 1,
            marginLeft: rpx(24),
        },
        actionText: {
            fontSize: fontSizeConst.content,
            includeFontPadding: false,
        },
        actionTextContainer: {
            marginLeft: rpx(24),
            width: rpx(120),
            paddingHorizontal: rpx(12),
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: rpx(30),
            height: rpx(58),
        },
    }),
);

export function showToast(config: IToastConfig) {
    const id = nanoid();
    const _config = {
        ...config,
        id,
    };
    const activeToast = activeToastStore.getValue();
    if (!activeToast) {
        activeToastStore.setValue(_config);
    } else {
        toastQueue.push(_config);
    }

    return id;
}
