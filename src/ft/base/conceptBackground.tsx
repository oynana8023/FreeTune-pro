import Theme from "@ft/theme";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import { StyleSheet } from "react-native";


interface IProps {
    /**
     * 渐变占屏幕高度的比例（0~1）。
     * 概念版的渐变只在顶部一段，向下逐渐融进纯白，滚动时不跟着内容走。
     */
    ratio?: number;
}

/**
 * 概念版页面底色：顶部浅蓝渐变 → 纯色。
 * 绝对定位铺满父容器，放在内容之下即可，不拦截手势。
 */
/** 统一的底色渐变分界（0-1），全站共用，避免各页各写一个 ratio 导致顶栏色带深浅不一 */
export const CONCEPT_BACKGROUND_RATIO = 0.3;

export default function ConceptBackground({ ratio = CONCEPT_BACKGROUND_RATIO }: IProps) {
    const palette = useConceptPalette();
    const theme = Theme.useTheme();
    const background = Theme.useBackground();

    // 自定义主题 + 用户设了背景图：渐变是 absoluteFill 的不透明实色，会把
    // PageBackground 里那张背景图整片盖掉（设置背景等于失效）。此时让位。
    if (!theme.id?.startsWith("p-") && background?.url) {
        return null;
    }

    return (
        <LinearGradient
            colors={palette.gradient as unknown as readonly [string, string, ...string[]]}
            locations={[0, ratio, 1] as const}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
        />
    );
}
