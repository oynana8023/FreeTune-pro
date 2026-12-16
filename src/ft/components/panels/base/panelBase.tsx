import useOrientation, { useBreakpoint } from "@ft/hooks/useOrientation";
import NativeUtils from "@ft/native/utils";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { motionDuration } from "@ft/tokens/motion";
import { PANEL_MAX_WIDTH } from "@ft/tokens/uiTokens";
import rpx, { vh, vw, responsiveStyles } from "@ft/utils/rpx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    BackHandler,
    DeviceEventEmitter,
    Keyboard,
    NativeEventSubscription,
    Pressable,
    StyleSheet,
} from "react-native";
import Animated, {
    Easing,
    EasingFunction,
    runOnJS,
    useAnimatedReaction,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { panelInfoStore } from "../usePanel";

const ANIMATION_EASING: EasingFunction = Easing.out(Easing.exp);
const ANIMATION_DURATION = 250;

const timingConfig = {
    duration: motionDuration(ANIMATION_DURATION),
    easing: ANIMATION_EASING,
};

interface IPanelBaseProps {
    keyboardAvoidBehavior?: "height" | "padding" | "position" | "none";
    height?: number;
    // 定位方式
    positionMethod?: "top" | "bottom";
    /** 横屏卡片宽度：card=460dp 以内（菜单/输入），wide=76vw 上限 760dp（歌词搜索等列表） */
    landscapeSize?: "card" | "wide";
    renderBody: (loading: boolean) => JSX.Element;
}

export default function (props: IPanelBaseProps) {
    const {
        height = vh(60),
        renderBody,
        positionMethod = "bottom",
        landscapeSize = "card",
    } = props;
    const snapPoint = useSharedValue(0);

    const palette = useConceptPalette();
    const [loading, setLoading] = useState(true); // 是否处于弹出状态
    /**
     * 键盘高度。
     *
     * 为什么不用 KeyboardAvoidingView：面板主体是 absolute 定位，KAV 拿不到内容尺寸，
     * 在 edge-to-edge 的 Android 15 上 adjustResize 又不生效，结果输入框被键盘直接盖住
     * （导入歌单/新建歌单/歌词搜索都复现）。这里改成自己听键盘事件，用位移 + 限高兜住。
     */
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const keyboardOffset = useSharedValue(0);
    const timerRef = useRef<any | undefined>(undefined);
    const safeAreaInsets = useSafeAreaInsets();
    const orientation = useOrientation();
    const breakpoint = useBreakpoint();
    // 宽屏把面板收窄居中：底部弹层横穿 2000dp 的平板会显得很空，也不便于视线收拢
    const isWide = breakpoint !== "compact";
    const useAnimatedBase = useMemo(
        // 横屏原来用 rpx(750)：rpx 以短边为基准，横屏短边就是屏高，
        // 750rpx 正好等于整屏高 → 面板铺满全屏、顶部背景全被吃掉。
        // 改成「短边全高」与 78% 视口高取小，横屏仍留出上方背景。
        () => (orientation === "horizontal" ? Math.min(rpx(750), vh(78)) : height),
        [orientation, height],
    );

    /**
     * 横屏弹层不走「竖屏 bottom sheet 拉宽」这条路。
     *
     * 竖屏的 sheet 是贴底全宽；直接搬到横屏会变成一条占满高度的窄柱，
     * 贴在屏幕一角（歌曲菜单、加入歌单、定时关闭都这样错位）。
     * 横屏统一改成「居中的浮动卡片」：宽度上限 460dp、左右留白，
     * 高度取 70% 视口并封顶 88%，四角同圆角，纵向也居中。
     */
    const landscapeWidth =
        landscapeSize === "wide"
            ? Math.min(vw(76), 760)
            : Math.min(vw(46), PANEL_MAX_WIDTH);
    const landscapeHeight = Math.min(vh(88), Math.max(height, vh(70)));
    // UI 线程 worklet 里不能调用 vh()（JS 函数），必须先在 JS 侧算成常量
    const landscapeEnterOffset = vh(18);

    const backHandlerRef = useRef<NativeEventSubscription | undefined>(undefined);

    const hideCallbackRef = useRef<Function[]>([]);

    useEffect(() => {
        snapPoint.value = withTiming(1, timingConfig);

        timerRef.current = setTimeout(() => {
            if (loading) {
                // 兜底
                setLoading(false);
            }
        }, 400);
        if (backHandlerRef.current) {
            backHandlerRef.current.remove();
            backHandlerRef.current = undefined;
        }
        backHandlerRef.current = BackHandler.addEventListener(
            "hardwareBackPress",
            () => {
                snapPoint.value = withTiming(0, timingConfig);
                return true;
            },
        );

        const listenerSubscription = DeviceEventEmitter.addListener(
            "hidePanel",
            (callback?: () => void) => {
                if (callback) {
                    hideCallbackRef.current.push(callback);
                }
                snapPoint.value = withTiming(0, timingConfig);
            },
        );

        return () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
            if (backHandlerRef.current) {
                backHandlerRef.current?.remove();
                backHandlerRef.current = undefined;
            }
            listenerSubscription.remove();
        };
        // 仅挂载时初始化一次；snapPoint 为稳定引用，loading 取初始值做兜底
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        const showSub = Keyboard.addListener("keyboardDidShow", e => {
            const kbHeight = e.endCoordinates?.height ?? 0;
            setKeyboardHeight(kbHeight);
            keyboardOffset.value = withTiming(kbHeight, timingConfig);
        });
        const hideSub = Keyboard.addListener("keyboardDidHide", () => {
            setKeyboardHeight(0);
            keyboardOffset.value = withTiming(0, timingConfig);
        });
        // 面板在键盘已经弹起时才打开（如从输入面板直接跳下一个面板）：
        // keyboardDidShow 已经错过，这里补一次当前高度，避免新面板一出现就被盖住
        const current = Keyboard.metrics?.()?.height ?? 0;
        if (current > 0) {
            setKeyboardHeight(current);
            keyboardOffset.value = current;
        }
        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, [keyboardOffset]);

    const maskAnimated = useAnimatedStyle(() => {
        return {
            opacity: snapPoint.value * 0.5,
        };
    });

    const panelAnimated = useAnimatedStyle(() => {
        return {
            transform: [
                orientation === "vertical"
                    ? {
                        translateY:
                            (1 - snapPoint.value) * useAnimatedBase -
                            (positionMethod === "bottom" ? keyboardOffset.value : 0),
                    }
                    : {
                        // 横屏卡片从下方轻轻浮起，不再从右侧滑入
                        translateY:
                            (1 - snapPoint.value) * landscapeEnterOffset,
                    },
            ],
        };
    }, [orientation, positionMethod, landscapeEnterOffset]);

    const mountPanel = useCallback(() => {
        setLoading(false);
    }, []);

    const unmountPanel = useCallback(() => {
        panelInfoStore.setValue({
            name: null,
            payload: null,
        });
        // 执行后清空，避免连续 showPanel 切换时回调累积导致重复执行
        const callbacks = hideCallbackRef.current;
        hideCallbackRef.current = [];
        callbacks.forEach(cb => cb?.());
    }, []);

    useAnimatedReaction(
        () => snapPoint.value,
        (result, prevResult) => {
            if (
                ((prevResult !== null && result > prevResult) ||
                    prevResult === null) &&
                result > 0.8
            ) {
                runOnJS(mountPanel)();
            }

            if (prevResult && result < prevResult && result === 0) {
                runOnJS(unmountPanel)();
            }
        },
        [],
    );

    // 面板主体动态样式：记忆化避免每次渲染重建对象（渲染热路径）
    const panelBodyStyle = useMemo(
        () => [
            style.wrapper,
            orientation === "horizontal"
                ? {
                    width: landscapeWidth,
                    height: landscapeHeight,
                    top: (vh(100) - landscapeHeight) / 2,
                    right: (vw(100) - landscapeWidth) / 2,
                    borderRadius: rpx(28),
                }
                : {
                    top:
                          positionMethod === "top"
                              ? NativeUtils.getWindowDimensions().height +
                                safeAreaInsets.top -
                                height -
                                safeAreaInsets.bottom
                              : undefined,
                    bottom: positionMethod === "bottom" ? 0 : undefined,
                    height:
                        positionMethod === "bottom" && keyboardHeight > 0
                            ? Math.min(
                                  height,
                                  NativeUtils.getWindowDimensions().height -
                                      keyboardHeight -
                                      safeAreaInsets.top,
                              )
                            : height,
                    // 顶部面板（歌词搜索）位置不动，用内边距把内容压到键盘上方
                    paddingBottom:
                        positionMethod === "top" ? keyboardHeight : 0,
                },
            isWide && orientation === "vertical" ? style.wrapperWide : null,
            { backgroundColor: palette.surfacePanel },
        ],
        [
            orientation,
            safeAreaInsets,
            positionMethod,
            height,
            palette.surfacePanel,
            isWide,
            keyboardHeight,
            landscapeWidth,
            landscapeHeight,
        ],
    );

    const panelBody = (
        <Animated.View
            accessibilityViewIsModal
            style={[...panelBodyStyle, panelAnimated]}>
            {renderBody(loading)}
        </Animated.View>
    );

    return (
        <>
            <Pressable hitSlop={8}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                style={style.maskWrapper}
                onPress={() => {
                    snapPoint.value = withTiming(0, timingConfig);
                }}>
                <Animated.View
                    style={[
                        style.maskWrapper,
                        style.mask,
                        { backgroundColor: palette.scrim },
                        maskAnimated,
                    ]}
                />
            </Pressable>
            {panelBody}
        </>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    maskWrapper: {
        position: "absolute",
        width: "100%",
        height: "100%",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 15000,
    },
    mask: {
        // 底色由 palette.scrim 提供（暖棕 / 纯黑随主题切换），这里只留透明度动画位
        opacity: 0.5,
    },
    wrapper: {
        position: "absolute",
        width: rpx(750),
        right: 0,
        borderTopLeftRadius: rpx(28),
        borderTopRightRadius: rpx(28),
        zIndex: 15010,
    },
    // 宽屏面板：让 left/right 同时为 0 并用 margin auto 居中，再限制最大宽度。
    // 只在宽屏追加，手机端保持原来的满宽 + 顶部圆角贴边效果。
    wrapperWide: {
        width: undefined,
        left: 0,
        right: 0,
        marginHorizontal: "auto",
        maxWidth: PANEL_MAX_WIDTH,
        borderTopLeftRadius: rpx(28),
        borderTopRightRadius: rpx(28),
    },
    }),
);
