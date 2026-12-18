import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { APP_FONT_FAMILY } from '@ft/tokens/font';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Color from 'color';
import React from 'react';
import { StyleSheet, TextInput, TextInputProps } from 'react-native';

interface IInputProps extends TextInputProps {
    fontColor?: string;
    hasHorizontalPadding?: boolean;
}

export default function Input(props: IInputProps) {
    const { fontColor, hasHorizontalPadding = true } = props;
    const palette = useConceptPalette();

    const currentColor = fontColor ?? palette.text;

    const defaultStyle = {
        color: currentColor,
        fontFamily: APP_FONT_FAMILY,
    };

    return (
        <TextInput
            placeholderTextColor={Color(currentColor).alpha(0.7).toString()}
            {...props}
            style={[
                hasHorizontalPadding
                    ? styles.container
                    : styles.containerWithoutPadding,
                defaultStyle,
                props?.style,
            ]}
        />
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            paddingVertical: 0,
            paddingHorizontal: rpx(24),
        },
        containerWithoutPadding: {
            padding: 0,
        },
    }),
);
