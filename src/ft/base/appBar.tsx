import { IIconName } from '@ft/base/icon';
import IconButton from '@ft/base/iconButton';
import ThemeText from '@ft/base/themeText';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import i18n from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { motionDuration } from '@ft/tokens/motion';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { useNavigation } from '@react-navigation/native';
import color from 'color';
import React, { ReactNode, useEffect, useState } from 'react';
import {
    LayoutRectangle,
    StatusBar as OriginalStatusBar,
    StyleProp,
    StyleSheet,
    TouchableWithoutFeedback,
    View,
    ViewStyle,
} from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

import ListItem from './listItem';
import Portal from './portal';

interface IAppBarProps {
    titleTextOpacity?: number;
    withStatusBar?: boolean;
    color?: string;
    /** 顶栏背景色（可选）。暖阳页面传 "transparent" 让渐变透上来；不传则用主题 appBar 色 */
    backgroundColor?: string;
    actions?: Array<{
        icon: IIconName;
        /** 读屏用文案；不传则退回图标名，至少不会念成「按钮」 */
        accessibilityLabel?: string;
        onPress?: () => void;
    }>;
    menu?: Array<{
        icon: IIconName;
        title: string;
        show?: boolean;
        onPress?: () => void;
    }>;
    menuWithStatusBar?: boolean;
    children?: string | ReactNode;
    containerStyle?: StyleProp<ViewStyle>;
    contentStyle?: StyleProp<ViewStyle>;
    actionComponent?: ReactNode;
    onBackPress?: () => void;
}

const ANIMATION_EASING = Easing.out(Easing.exp);
const ANIMATION_DURATION = 500;

const timingConfig = {
    duration: motionDuration(ANIMATION_DURATION),
    easing: ANIMATION_EASING,
};

export default function AppBar(props: IAppBarProps) {
    const {
        titleTextOpacity = 1,
        withStatusBar,
        color: _color,
        backgroundColor,
        actions = [],
        menu = [],
        menuWithStatusBar = true,
        containerStyle,
        contentStyle,
        children,
        actionComponent,
        onBackPress,
    } = props;

    const palette = useConceptPalette();
    const navigation = useNavigation();
    // 宽屏（横屏/平板/折叠展开）：rpx 以短边为基准会被放大，顶栏需压缩；竖屏保持原尺寸
    const isWide = useBreakpoint() !== 'compact';

    // 暖阳主题：默认顶栏用渐变顶色（与 ConceptBackground 无缝衔接）+ 暖棕文字，
    // 不再用上游那条深灰/纯色 appBar。显式传入 backgroundColor/color 的页面（如设置页）优先。
    const bgColor = backgroundColor ?? palette.gradient[0];
    const contentColor = _color ?? palette.text;

    const [showMenu, setShowMenu] = useState(false);
    const [menuIconLayout, setMenuIconLayout] =
        useState<LayoutRectangle | null>(null);
    const scaleRate = useSharedValue(0);

    useEffect(() => {
        if (showMenu) {
            scaleRate.value = withTiming(1, timingConfig);
        } else {
            scaleRate.value = withTiming(0, timingConfig);
        }
    }, [showMenu, scaleRate]);

    const transformStyle = useAnimatedStyle(() => {
        return {
            opacity: scaleRate.value,
        };
    });

    return (
        <>
            {withStatusBar ? (
                <View
                    style={{
                        height: OriginalStatusBar.currentHeight ?? 0,
                        backgroundColor: bgColor,
                    }}
                />
            ) : null}
            <View
                style={[
                    styles.container,
                    isWide && styles.containerWide,
                    containerStyle,
                    { backgroundColor: bgColor },
                ]}
            >
                <IconButton
                    name="arrow-left"
                    sizeType="normal"
                    color={contentColor}
                    accessibilityLabel={i18n.t('common.back')}
                    style={globalStyle.notShrink}
                    onPress={
                        onBackPress ||
                        (() => {
                            navigation.goBack();
                        })
                    }
                />
                <View style={[globalStyle.grow, styles.content, contentStyle]}>
                    {typeof children === 'string' ? (
                        <ThemeText
                            fontSize={isWide ? 'subTitle' : 'title'}
                            fontWeight="bold"
                            numberOfLines={1}
                            color={
                                titleTextOpacity !== 1
                                    ? color(contentColor)
                                          .alpha(titleTextOpacity)
                                          .toString()
                                    : contentColor
                            }
                        >
                            {children}
                        </ThemeText>
                    ) : (
                        children
                    )}
                </View>
                {actions.map((action, index) => (
                    <IconButton
                        key={index}
                        name={action.icon}
                        sizeType="normal"
                        color={contentColor}
                        accessibilityLabel={
                            action.accessibilityLabel ?? action.icon
                        }
                        style={[globalStyle.notShrink, styles.rightButton]}
                        onPress={action.onPress}
                    />
                ))}
                {actionComponent ?? null}
                {menu?.length ? (
                    <IconButton
                        name="ellipsis-vertical"
                        sizeType="normal"
                        accessibilityLabel={i18n.t('common.more')}
                        onLayout={evt => {
                            setMenuIconLayout(evt.nativeEvent.layout);
                        }}
                        color={contentColor}
                        style={[globalStyle.notShrink, styles.rightButton]}
                        onPress={() => {
                            setShowMenu(true);
                        }}
                    />
                ) : null}
            </View>
            <Portal>
                {showMenu ? (
                    <TouchableWithoutFeedback
                        onPress={() => {
                            setShowMenu(false);
                        }}
                    >
                        <View style={styles.blocker} />
                    </TouchableWithoutFeedback>
                ) : null}
                <>
                    <Animated.View
                        pointerEvents={showMenu ? 'auto' : 'none'}
                        style={[
                            {
                                borderBottomColor: palette.surface,
                                left:
                                    (menuIconLayout?.x ?? 0) +
                                    (menuIconLayout?.width ?? 0) / 2 -
                                    rpx(10),
                                top:
                                    (menuIconLayout?.y ?? 0) +
                                    (menuIconLayout?.height ?? 0) +
                                    (menuWithStatusBar
                                        ? OriginalStatusBar.currentHeight ?? 0
                                        : 0),
                            },
                            transformStyle,
                            styles.bubbleCorner,
                        ]}
                    />
                    <Animated.View
                        pointerEvents={showMenu ? 'auto' : 'none'}
                        style={[
                            {
                                backgroundColor: palette.surface,
                                right: rpx(24),
                                top:
                                    (menuIconLayout?.y ?? 0) +
                                    (menuIconLayout?.height ?? 0) +
                                    rpx(20) +
                                    (menuWithStatusBar
                                        ? OriginalStatusBar.currentHeight ?? 0
                                        : 0),
                                shadowColor: palette.shadow,
                            },
                            transformStyle,
                            styles.menu,
                        ]}
                    >
                        {menu.map(it =>
                            it.show !== false ? (
                                <ListItem
                                    key={it.title}
                                    withHorizontalPadding
                                    heightType="small"
                                    onPress={() => {
                                        setShowMenu(false);
                                        // async
                                        setTimeout(() => {
                                            it.onPress?.();
                                        }, 20);
                                    }}
                                >
                                    <ListItem.ListItemIcon icon={it.icon} />
                                    <ListItem.Content title={it.title} />
                                </ListItem>
                            ) : null,
                        )}
                    </Animated.View>
                </>
            </Portal>
        </>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            width: '100%',
            zIndex: 10000,
            height: rpx(88),
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: rpx(24),
        },
        // 顶部固定条：宽屏（横屏/平板/折叠）永久保持极窄。
        // 用固定 dp 而非 rpx，避免横屏下 rpx 以短边为基准反而被放大；
        // 二级/三级页统一生效，竖屏仍用上方 rpx(88) 的常规高度。
        containerWide: {
            height: 46,
            paddingHorizontal: 12,
        },
        content: {
            flexDirection: 'row',
            flexBasis: 0,
            alignItems: 'center',
            paddingHorizontal: rpx(24),
        },
        rightButton: {
            marginLeft: rpx(28),
        },
        blocker: {
            position: 'absolute',
            bottom: 0,
            left: 0,
            width: '100%',
            height: '100%',
            zIndex: 10010,
        },
        bubbleCorner: {
            position: 'absolute',
            borderColor: 'transparent',
            borderWidth: rpx(10),
            zIndex: 10012,
            transformOrigin: 'right top',
            opacity: 0,
        },
        menu: {
            width: rpx(340),
            maxHeight: rpx(600),
            borderRadius: rpx(8),
            zIndex: 10011,
            position: 'absolute',
            opacity: 0,
            shadowOffset: {
                width: 0,
                height: 2,
            },
            shadowOpacity: 0.23,
            shadowRadius: 2.62,
            elevation: 4,
        },
    }),
);
