import ThemeText from "@ft/base/themeText";
import { CustomizedColors } from "@ft/hooks/useColors";
import rpx from "@ft/utils/rpx";
import React from "react";
import { Pressable, StyleProp, ViewStyle } from "react-native";

interface IButtonProps {
    withHorizontalPadding?: boolean;
    style?: StyleProp<ViewStyle>;
    hitSlop?: number;
    children: string;
    fontColor?: keyof CustomizedColors;
    onPress?: () => void;
}
export default function (props: IButtonProps) {
    const { children, onPress, fontColor, hitSlop, withHorizontalPadding } =
        props;
    return (
        <Pressable
            {...props}
            style={({ pressed }) => [
                withHorizontalPadding
                    ? {
                        paddingHorizontal: rpx(24),
                    }
                    : null,
                props.style,
                { opacity: pressed ? 0.6 : 1 },
            ]}
            hitSlop={hitSlop ?? (withHorizontalPadding ? 0 : rpx(28))}
            onPress={onPress}
            accessibilityRole="button"
            accessible
            accessibilityLabel={children}>
            <ThemeText fontColor={fontColor}>{children}</ThemeText>
        </Pressable>
    );
}
