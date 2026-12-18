import { timingConfig } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect } from 'react';
import {
    StyleSheet,
    SwitchProps,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

interface ISwitchProps extends SwitchProps {}

const fixedWidth = rpx(40);

export default function ThemeSwitch(props: ISwitchProps) {
    const { value, onValueChange } = props;
    const palette = useConceptPalette();

    const sharedValue = useSharedValue(value ? 1 : 0);

    useEffect(() => {
        sharedValue.value = value ? 1 : 0;
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 引用恒定（setter/动画值），写进依赖只会多渲染
    }, [value]);

    const thumbStyle = useAnimatedStyle(() => {
        return {
            transform: [
                {
                    translateX: withTiming(
                        sharedValue.value * fixedWidth,
                        timingConfig.animationNormal,
                    ),
                },
            ],
        };
    });

    return (
        <TouchableWithoutFeedback
            accessibilityRole="switch"
            accessibilityState={{
                checked: !!value,
                disabled: !!props.disabled,
            }}
            accessibilityLabel={props.accessibilityLabel}
            accessibilityHint={props.accessibilityHint}
            onPress={() => {
                onValueChange?.(!value);
            }}
        >
            <View
                style={[
                    styles.container,
                    {
                        backgroundColor: value
                            ? palette.accent
                            : palette.textSecondary,
                    },
                    props?.style,
                ]}
            >
                <Animated.View style={[styles.thumb, thumbStyle]} />
            </View>
        </TouchableWithoutFeedback>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            width: rpx(80),
            height: rpx(40),
            borderRadius: rpx(40),
            justifyContent: 'center',
        },
        thumb: {
            width: rpx(34),
            height: rpx(34),
            borderRadius: rpx(16),
            backgroundColor: '#FFFDFA', // 暖白滑块，暗色下也不刺眼
            left: rpx(3),
        },
    }),
);
