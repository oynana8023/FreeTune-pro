/**
 * Slider 兼容层：把旧 @react-native-community/slider 的 props 映射到上游 ui/Slider。
 * 面板代码保持原样，换实现不换调用。
 */
import React from 'react';

import { Slider as UpstreamSlider } from '@/components/ui/Slider';

import type { StyleProp, ViewStyle } from 'react-native';


interface ILegacySliderProps {
    value: number;
    minimumValue?: number;
    maximumValue: number;
    step?: number;
    onSlidingStart?: () => void;
    onValueChange?: (value: number) => void;
    onSlidingComplete?: (value: number) => void;
    /** 旧 API 的着色参数：映射到上游 Slider 的 trackColor / fillColor / thumbColor（保暖阳色） */
    minimumTrackTintColor?: string;
    maximumTrackTintColor?: string;
    thumbTintColor?: string;
    disabled?: boolean;
    style?: StyleProp<ViewStyle>;
}

export default function Slider(props: ILegacySliderProps) {
    const {
        value,
        minimumValue = 0,
        maximumValue,
        step,
        onSlidingStart,
        onValueChange,
        onSlidingComplete,
        disabled,
        style,
        minimumTrackTintColor,
        maximumTrackTintColor,
        thumbTintColor,
    } = props;

    return (
        <UpstreamSlider
            value={value}
            min={minimumValue}
            max={maximumValue}
            step={step}
            disabled={disabled}
            // 旧 tint 直通上游颜色口子：不传则沿用上游 token，传了就是我们的暖阳色
            fillColor={minimumTrackTintColor || undefined}
            trackColor={maximumTrackTintColor || undefined}
            thumbColor={thumbTintColor || undefined}
            onChangeStart={onSlidingStart}
            onChange={onValueChange}
            onChangeEnd={onSlidingComplete}
            style={style as ViewStyle | undefined}
        />
    );
}
