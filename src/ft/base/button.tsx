import ThemeText from '@ft/base/themeText';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React from 'react';
import {
    GestureResponderEvent,
    StyleProp,
    StyleSheet,
    TouchableOpacity,
    ViewStyle,
} from 'react-native';

export function Button(props: {
    type?: 'normal' | 'primary';
    text: string;
    style?: StyleProp<ViewStyle>;
    onPress?: (evt: GestureResponderEvent) => void;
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
            flexShrink: 0,
            justifyContent: 'center',
            alignItems: 'center',
            height: rpx(72),
        },
    }),
);
