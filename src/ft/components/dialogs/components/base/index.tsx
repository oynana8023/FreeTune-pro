import Divider from '@ft/base/divider';
import ThemeText from '@ft/base/themeText';
import useOrientation from '@ft/hooks/useOrientation';
import { timingConfig } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { fontSizeConst } from '@ft/tokens/uiConst';
import rpx, { vh, vw, responsiveStyles } from '@ft/utils/rpx';
import React, { ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
    BackHandler,
    Keyboard,
    NativeEventSubscription,
    StyleProp,
    StyleSheet,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
    ViewStyle,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

interface IDialogProps {
    onDismiss?: () => void;
    children?: ReactNode;
}

function Dialog(props: IDialogProps) {
    const { children, onDismiss } = props;

    const sharedShowValue = useSharedValue(0);
    const palette = useConceptPalette();
    const backHandlerRef = useRef<NativeEventSubscription | undefined>(
        undefined,
    );
    // 带输入框的对话框（定时关闭、插件订阅）同样会被键盘盖住下半截：
    // 居中卡片按键盘高度的一半上移，保证输入框和按钮都在键盘之上。
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const orientation = useOrientation();

    // 对话框宽度
    const dialogContainerStyle: ViewStyle =
        orientation === 'vertical'
            ? {
                  width: vw(100) - rpx(72),
              }
            : {
                  // 横屏 / 平板：80% 在 1600dp 屏上会撑到 1280dp，一行字横跨两米。
                  // 与底部面板同一口径，收拢到 600dp 居中。
                  width: '80%',
                  maxWidth: 600,
              };

    useEffect(() => {
        sharedShowValue.value = 1;
        if (backHandlerRef.current) {
            backHandlerRef.current?.remove();
            backHandlerRef.current = undefined;
        }
        backHandlerRef.current = BackHandler.addEventListener(
            'hardwareBackPress',
            () => {
                onDismiss?.();
                return true;
            },
        );

        const showSub = Keyboard.addListener('keyboardDidShow', e =>
            setKeyboardHeight(e.endCoordinates?.height ?? 0),
        );
        const hideSub = Keyboard.addListener('keyboardDidHide', () =>
            setKeyboardHeight(0),
        );
        return () => {
            showSub.remove();
            hideSub.remove();
            sharedShowValue.value = 0;
            if (backHandlerRef.current) {
                backHandlerRef.current?.remove();
                backHandlerRef.current = undefined;
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    const containerStyle = useAnimatedStyle(() => {
        return {
            opacity: withTiming(
                sharedShowValue.value,
                timingConfig.animationFast,
            ),
        };
    });

    const scaleAnimationStyle = useAnimatedStyle(() => {
        return {
            transform: [
                {
                    scale: withTiming(
                        0.9 + sharedShowValue.value * 0.1,
                        timingConfig.animationFast,
                    ),
                },
            ],
        };
    });

    return (
        <View style={styles.backContainer}>
            <TouchableWithoutFeedback
                style={styles.container}
                onPress={onDismiss}
            >
                <Animated.View
                    style={[
                        styles.container,
                        containerStyle,
                        { backgroundColor: palette.scrim },
                    ]}
                />
            </TouchableWithoutFeedback>
            <Animated.View
                style={[
                    styles.dialogContainer,
                    dialogContainerStyle,
                    containerStyle,
                    keyboardHeight > 0
                        ? { transform: [{ translateY: -keyboardHeight / 2 }] }
                        : null,
                    scaleAnimationStyle,
                    {
                        backgroundColor: palette.surfacePanel,
                        shadowColor: palette.shadow,
                    },
                ]}
            >
                {children}
            </Animated.View>
        </View>
    );
}

interface IDialogTitleProps {
    children?: ReactNode;
    withDivider?: boolean;
    stringContent?: boolean;
    containerStyle?: StyleProp<ViewStyle>;
}

function Title(props: IDialogTitleProps) {
    const { children, withDivider, stringContent, containerStyle } = props;

    return (
        <>
            <View style={[styles.titleContainer, containerStyle]}>
                {typeof children === 'string' || stringContent ? (
                    <ThemeText
                        fontSize="title"
                        fontWeight="bold"
                        numberOfLines={1}
                    >
                        {children}
                    </ThemeText>
                ) : (
                    children
                )}
            </View>
            {withDivider ? <Divider /> : null}
        </>
    );
}

interface IDialogContentProps {
    children?: ReactNode;
    style?: StyleProp<ViewStyle>;
    needScroll?: boolean;
}

function Content(props: IDialogContentProps) {
    const { children, style, needScroll } = props;

    const content =
        typeof children === 'string' ? (
            <ThemeText fontSize="content" style={styles.defaultFontStyle}>
                {children}
            </ThemeText>
        ) : (
            children
        );

    return (
        <View
            style={[
                styles.contentContainer,
                {
                    maxHeight: vh(50),
                },
                style,
            ]}
        >
            {needScroll ? <ScrollView>{content}</ScrollView> : content}
        </View>
    );
}

interface IDialogActionsProps {
    children?: ReactNode;
    actions?: Array<{
        title: string;
        type?: 'normal' | 'primary';
        show?: boolean;
        onPress?: () => void;
    }>;
    style?: StyleProp<ViewStyle>;
}

function Actions(props: IDialogActionsProps) {
    const { children, style, actions } = props;

    const validActions = useMemo(
        () => actions?.filter(it => it.show !== false),
        [actions],
    );

    const _children = validActions?.length ? (
        <>
            {validActions.map((it, index) =>
                it.show === false ? null : (
                    <BottomButton
                        key={index}
                        style={index === 0 ? null : styles.actionButton}
                        onPress={it.onPress}
                        text={it.title}
                        type={it.type}
                    />
                ),
            )}
        </>
    ) : (
        children
    );

    return (
        <View style={[styles.actionsContainer, style]}>
            {typeof children === 'string' ? (
                <ThemeText fontSize="content" numberOfLines={1}>
                    {children}
                </ThemeText>
            ) : (
                _children
            )}
        </View>
    );
}

function BottomButton(props: {
    type?: 'normal' | 'primary';
    text: string;
    style?: StyleProp<ViewStyle>;
    onPress?: () => void;
}) {
    const { type = 'normal', text, style, onPress } = props;
    const palette = useConceptPalette();

    return (
        <TouchableOpacity
            activeOpacity={0.6}
            onPress={onPress}
            style={[
                styles.bottomBtn,
                {
                    backgroundColor:
                        type === 'normal'
                            ? palette.surfaceMuted
                            : palette.accent,
                },
                style,
            ]}
        >
            <ThemeText color={type === 'normal' ? undefined : palette.onAccent}>
                {text}
            </ThemeText>
        </TouchableOpacity>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        bottomBtn: {
            borderRadius: rpx(36),
            flex: 1,
            flexShrink: 0,
            justifyContent: 'center',
            alignItems: 'center',
            height: rpx(72),
        },
        backContainer: {
            position: 'absolute',
            zIndex: 16299,
            width: '100%',
            height: '100%',
            left: 0,
            top: 0,
            alignItems: 'center',
            justifyContent: 'center',
        },
        container: {
            zIndex: 16300,
            position: 'absolute',
            width: '100%',
            height: '100%',
            left: 0,
            top: 0,
        },
        dialogContainer: {
            position: 'absolute',
            width: '80%',
            zIndex: 16310,
            borderRadius: rpx(24),
            backgroundColor: 'transparent',
            shadowOffset: {
                width: 0,
                height: 2,
            },
            shadowOpacity: 0.5,
            shadowRadius: 4,

            elevation: 5,
        },

        defaultFontStyle: {
            lineHeight: fontSizeConst.content * 1.5,
        },

        /**** title */
        titleContainer: {
            height: rpx(88),
            width: '100%',
            alignItems: 'center',
            justifyContent: 'center',
            flexDirection: 'row',
            paddingHorizontal: rpx(24),
        },
        /** content */
        contentContainer: {
            width: '100%',
            paddingHorizontal: rpx(24),
            paddingVertical: rpx(36),
        },
        /** actions */
        actionsContainer: {
            width: '100%',
            height: rpx(88),
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'flex-end',
            paddingHorizontal: rpx(24),
            marginBottom: rpx(12),
            flexWrap: 'nowrap',
        },
        actionButton: {
            marginLeft: rpx(24),
        },
    }),
);

Dialog.Title = Title;
Dialog.Content = Content;
Dialog.Actions = Actions;

export default Dialog;
