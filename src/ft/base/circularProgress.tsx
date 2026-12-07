/**
 * 圆环进度（替代 react-native-circular-progress-indicator）
 *
 * 上游已带 react-native-svg，这里用 Circle + strokeDasharray 自绘，
 * props 语义与旧组件对齐（value 为 0-100 百分比），调用处无需改。
 */
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

interface ICircularProgressProps {
    value: number;
    radius: number;
    activeStrokeWidth?: number;
    inActiveStrokeWidth?: number;
    inActiveStrokeOpacity?: number;
    activeStrokeColor?: string;
    inActiveStrokeColor?: string;
    /** 动画时长（保留旧 props 兼容，SVG 实现不插值） */
    duration?: number;
    children?: ReactNode;
}

export default function CircularProgress({
    value,
    radius,
    activeStrokeWidth = 4,
    inActiveStrokeWidth = 2,
    inActiveStrokeOpacity = 0.2,
    activeStrokeColor,
    inActiveStrokeColor,
    children,
}: ICircularProgressProps) {
    const palette = useConceptPalette();
    const activeColor = activeStrokeColor ?? palette.accent;
    const inActiveColor = inActiveStrokeColor ?? palette.divider;
    const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
    const strokeWidth = Math.max(activeStrokeWidth, inActiveStrokeWidth);
    const size = radius * 2 + strokeWidth;
    const center = size / 2;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - clamped / 100);

    return (
        <View style={{ width: size, height: size }}>
            <Svg width={size} height={size}>
                <Circle
                    cx={center}
                    cy={center}
                    r={radius}
                    stroke={inActiveColor}
                    strokeOpacity={inActiveStrokeOpacity}
                    strokeWidth={inActiveStrokeWidth}
                    fill="none"
                />
                <Circle
                    cx={center}
                    cy={center}
                    r={radius}
                    stroke={activeColor}
                    strokeWidth={activeStrokeWidth}
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="round"
                    fill="none"
                    // 从 12 点方向起画
                    transform={`rotate(-90 ${center} ${center})`}
                />
            </Svg>
            <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
        </View>
    );
}

const styles = StyleSheet.create({
    center: {
        alignItems: 'center',
        justifyContent: 'center',
    },
});
