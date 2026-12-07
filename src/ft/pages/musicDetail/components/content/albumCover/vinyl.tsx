
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx from "@ft/utils/rpx";
import React, { useEffect, useRef } from "react";
import { Animated, Easing, StyleSheet, View } from "react-native";
import {
    Defs,
    Image as SvgImage,
    Mask,
    RadialGradient,
    Rect,
    Stop,
    Svg,
} from "react-native-svg";

interface IProps {
    /** 封面直径 */
    size: number;
    artwork?: string;
    /** 是否随播放旋转 */
    spinning: boolean;
    /** 切歌时重置角度 */
    resetKey?: string;
}

/**
 * 播放页主视觉：旋转的圆形封面（暖阳主题）
 *
 * 关键修复（真机中间空白）：之前把 FastImage 放进带 transform 的 Animated.View、
 * 又用 absoluteFillObject，Android 的 react-native-fast-image 在该组合下不渲染。
 * 现在 FastImage 直接给明确的 width/height/borderRadius 并带兜底背景色，
 * 旋转动画作用在外层 Animated.View 上，图片节点本身结构最简单，确保真机显示。
 *
 * 边缘羽化（2026-12-03 重做）：
 * 旧实现用「固定颜色」的 SVG 渐变去盖边缘，而真实背景是「暖色渐变 + 模糊放大的封面」，
 * 颜色处处不同——用单一颜色去盖必然留下一条对不上色的色带（截图里封面下缘那条
 * 水平直线就是这么来的）。新实现改用 alpha 蒙版（MaskedView）：让封面自身的透明度
 * 从内圈 74% 开始平滑降到边缘 0，直接透出真实背景。无论背景是什么颜色/图片，
 * 边缘都自然融入，不再有任何切割线或色圈。蒙版是静态且不随封面旋转的（径向对称）。
 */
export default function Vinyl({ size, artwork, spinning, resetKey }: IProps) {
    const palette = useConceptPalette();
    const rotateValue = useRef(new Animated.Value(0)).current;
    const animationRef = useRef<Animated.CompositeAnimation | null>(null);
    // 每个实例一个稳定的渐变 id，避免同页多实例时 url(#id) 冲突
    const featherId = useRef(
        `coverFeather_${Math.random().toString(36).slice(2)}`,
    ).current;
    const maskId = useRef(
        `coverMask_${Math.random().toString(36).slice(2)}`,
    ).current;

    useEffect(() => {
        rotateValue.setValue(0);
    }, [resetKey, rotateValue]);

    useEffect(() => {
        if (!spinning) {
            animationRef.current?.stop();
            return;
        }
        const animation = Animated.loop(
            Animated.timing(rotateValue, {
                toValue: 1,
                duration: 30000,
                easing: Easing.linear,
                useNativeDriver: true,
            }),
        );
        animationRef.current = animation;
        animation.start();
        return () => {
            animation.stop();
        };
    }, [spinning, rotateValue]);

    const rotate = rotateValue.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "360deg"],
    });

    const safeSize = size > 0 ? size : rpx(400);


    // 用 react-native-svg 的 alpha 蒙版直接裁切封面：
    // 上游未提供 MaskedView 原生模块，Svg 的 <Mask> 能做到同样的「内圈实心、边缘渐隐」。
    return (
        <View style={[styles.root, { width: safeSize, height: safeSize }]}>
            <Animated.View
                style={[
                    styles.wrapper,
                    {
                        width: safeSize,
                        height: safeSize,
                        transform: [{ rotate }],
                    },
                ]}>
                <Svg width={safeSize} height={safeSize}>
                    <Defs>
                        <RadialGradient id={featherId} cx="50%" cy="50%" r="50%">
                            <Stop offset="0%" stopColor="#fff" stopOpacity="1" />
                            <Stop offset="70%" stopColor="#fff" stopOpacity="1" />
                            <Stop offset="86%" stopColor="#fff" stopOpacity="0.72" />
                            <Stop offset="100%" stopColor="#fff" stopOpacity="0" />
                        </RadialGradient>
                        <Mask id={maskId}>
                            <Rect
                                width={safeSize}
                                height={safeSize}
                                fill={`url(#${featherId})`}
                            />
                        </Mask>
                    </Defs>
                    {artwork ? (
                        <SvgImage
                            x={0}
                            y={0}
                            width={safeSize}
                            height={safeSize}
                            href={{ uri: artwork }}
                            preserveAspectRatio="xMidYMid slice"
                            mask={`url(#${maskId})`}
                        />
                    ) : (
                        <Rect
                            width={safeSize}
                            height={safeSize}
                            fill={palette.surfaceMuted}
                            mask={`url(#${maskId})`}
                        />
                    )}
                </Svg>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        alignItems: "center",
        justifyContent: "center",
    },
    wrapper: {
        alignItems: "center",
        justifyContent: "center",
    },
});
