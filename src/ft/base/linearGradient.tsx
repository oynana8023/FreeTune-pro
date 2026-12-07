/**
 * react-native-linear-gradient → expo-linear-gradient 兼容层。
 * 旧 props 是 `colors: string[]` + `start/end: {x,y}`（0~1），
 * expo 用 `colors` + `start/end`（同样是 0~1 的 {x,y}），直接透传即可。
 */
import { LinearGradient as ExpoLinearGradient } from 'expo-linear-gradient';
import React from 'react';

import type { StyleProp, ViewStyle } from 'react-native';

interface ILegacyLinearGradientProps {
    colors: readonly string[];
    start?: { x: number; y: number };
    end?: { x: number; y: number };
    locations?: readonly number[];
    style?: StyleProp<ViewStyle>;
    pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
    children?: React.ReactNode;
}

export default function LinearGradient({
    colors,
    start,
    end,
    locations,
    style,
    pointerEvents,
    children,
}: ILegacyLinearGradientProps) {
    return (
        <ExpoLinearGradient
            colors={colors as unknown as readonly [string, string, ...string[]]}
            start={start}
            end={end}
            locations={locations as unknown as readonly [number, number, ...number[]] | undefined}
            style={style}
            pointerEvents={pointerEvents}>
            {children}
        </ExpoLinearGradient>
    );
}
