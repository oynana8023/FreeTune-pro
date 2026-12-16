
import Icon, { IIconName } from "@ft/base/icon";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx from "@ft/utils/rpx";
import React from "react";
import { Pressable, StyleSheet, ViewStyle } from "react-native";

interface IProps {
    name: IIconName;
    onPress?: () => void;
    size?: number;
    iconSize?: number;
    color?: string;
    /** 实心强调色（用于主操作），默认半透明玻璃底 */
    solid?: boolean;
    style?: ViewStyle | ViewStyle[];
    accessibilityLabel?: string;
}

/**
 * 概念版的圆形图标按钮：半透明白底 + 细边 + 轻微阴影。
 * 对应截图里搜索/设置/更多那一排圆按钮。
 */
export default function ConceptIconButton({
    name,
    onPress,
    size,
    iconSize,
    color,
    solid = false,
    style,
    accessibilityLabel,
}: IProps) {
    const palette = useConceptPalette();
    // 44dp 触控标准：原来 68rpx ≈ 33dp，单手点右上角「搜索/更多」经常空点
    const buttonSize = size ?? rpx(88);

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            onPress={onPress}
            hitSlop={8}
            android_ripple={{ color: palette.divider, borderless: true }}
            style={({ pressed }) => [
                styles.base,
                {
                    width: buttonSize,
                    height: buttonSize,
                    borderRadius: buttonSize / 2,
                    backgroundColor: solid ? palette.accent : palette.iconButtonBg,
                    borderColor: solid ? palette.accent : palette.divider,
                    opacity: pressed ? 0.7 : 1,
                },
                style,
            ]}>
            <Icon
                name={name}
                size={iconSize ?? rpx(36)}
                color={color ?? (solid ? palette.onAccent : palette.text)}
            />
        </Pressable>
    );
}

const styles = StyleSheet.create({
    base: {
        alignItems: "center",
        justifyContent: "center",
        borderWidth: StyleSheet.hairlineWidth,
    },
});
