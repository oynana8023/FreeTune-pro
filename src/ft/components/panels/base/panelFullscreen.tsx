import ConceptBackground from "@ft/base/conceptBackground";
import useOrientation from "@ft/hooks/useOrientation";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { motionDuration } from "@ft/tokens/motion";
import { vh } from "@ft/utils/rpx";
import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
    BackHandler,
    DeviceEventEmitter,
    NativeEventSubscription,
    Pressable,
    StyleSheet,
    ViewStyle,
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

import { panelInfoStore } from "../usePanel";


const ANIMATION_EASING: EasingFunction = Easing.out(Easing.exp);
const ANIMATION_DURATION = 250;

const timingConfig = {
    duration: motionDuration(ANIMATION_DURATION),
    easing: ANIMATION_EASING,
};

interface IPanelFullScreenProps {
    // 有遮罩
    hasMask?: boolean;
    // 内容
    children?: React.ReactNode;
    // 内容区样式
    containerStyle?: ViewStyle;

    animationType?: "SlideToTop" | "Scale";
}

export default function (props: IPanelFullScreenProps) {
    const {
        hasMask,
        containerStyle,
        children,
        animationType = "SlideToTop",
    } = props;
    const snapPoint = useSharedValue(0);

    const palette = useConceptPalette();

    const backHandlerRef = useRef<NativeEventSubscription | undefined>(undefined);

    const hideCallbackRef = useRef<Function[]>([]);

    const orientation = useOrientation();
    // orientation 仅作为重算触发器：屏幕旋转后需重新测量 vh(100)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const windowHeight = useMemo(() => vh(100), [orientation]);

    useEffect(() => {
        // 与其它面板一致，入场走动画而非瞬间赋值，避免全屏面板"闪现"
        snapPoint.value = withTiming(1, timingConfig);

        if (backHandlerRef.current) {
            backHandlerRef.current?.remove();
            backHandlerRef.current = undefined;
        }
        backHandlerRef.current = BackHandler.addEventListener(
            "hardwareBackPress",
            () => {
                snapPoint.value = 0;
                return true;
            },
        );

        const listenerSubscription = DeviceEventEmitter.addListener(
            "hidePanel",
            (callback?: () => void) => {
                if (callback) {
                    hideCallbackRef.current.push(callback);
                }
                snapPoint.value = 0;
            },
        );

        return () => {
            if (backHandlerRef.current) {
                backHandlerRef.current?.remove();
                backHandlerRef.current = undefined;
            }
            listenerSubscription.remove();
        };
        // 仅挂载时初始化一次；snapPoint 为稳定引用
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const maskAnimated = useAnimatedStyle(() => {
        return {
            opacity: withTiming(snapPoint.value * 0.5, timingConfig),
        };
    });

    const panelAnimated = useAnimatedStyle(() => {
        if (animationType === "SlideToTop") {
            return {
                transform: [
                    {
                        translateY: withTiming(
                            (1 - snapPoint.value) * windowHeight,
                            timingConfig,
                        ),
                    },
                ],
            };
        } else {
            return {
                transform: [
                    {
                        scale: withTiming(
                            0.3 + snapPoint.value * 0.7,
                            timingConfig,
                        ),
                    },
                ],
                opacity: withTiming(snapPoint.value, timingConfig),
            };
        }
    });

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
            if (prevResult && result < prevResult && result === 0) {
                runOnJS(unmountPanel)();
            }
        },
        [],
    );
    return (
        <>
            {hasMask ? (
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
            ) : null}
            <Animated.View
                pointerEvents={hasMask ? "box-none" : undefined}
                style={[
                    style.wrapper,
                    !hasMask
                        ? {
                            // 暖阳主题：无遮罩的全屏面板（评论/编辑歌单等）用暖阳渐变底，
                            // 不再用 palette.surface 的纯白，避免与其它页面的暖底色割裂
                            backgroundColor: palette.gradient[2],
                        }
                        : null,
                    panelAnimated,
                    containerStyle,
                ]}>
                {/* 暖阳渐变底铺在内容之下：无遮罩面板才需要，有遮罩（如图片查看器）保持透明 */}
                {!hasMask ? <ConceptBackground /> : null}
                {children}
            </Animated.View>
        </>
    );
}

const style = StyleSheet.create({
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
        // 底色由 palette.scrim 提供，随主题在暖棕/纯黑之间切换
        opacity: 0.5,
    },
    wrapper: {
        position: "absolute",
        width: "100%",
        height: "100%",
        bottom: 0,
        right: 0,
        zIndex: 15010,
        flexDirection: "column",
    },
    kbContainer: {
        zIndex: 15010,
    },
});
