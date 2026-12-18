import Icon, { IIconName } from '@ft/base/icon';
import { mapLegacyColor, useConceptPalette } from '@ft/tokens/conceptTokens';
import { ColorKey, colorMap, iconSizeConst } from '@ft/tokens/uiConst';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { TapGestureHandler } from 'react-native-gesture-handler';
import { SvgProps } from 'react-native-svg';

interface IIconButtonProps extends SvgProps {
    name: IIconName;
    style?: SvgProps['style'];
    sizeType?: keyof typeof iconSizeConst;
    fontColor?: ColorKey;
    color?: string;
    onPress?: () => void;
    accessibilityLabel?: string;
    disabled?: boolean;
}
export function IconButtonWithGesture(props: IIconButtonProps) {
    const {
        name,
        sizeType: size = 'normal',
        fontColor = 'normal',
        onPress,
        style,
        accessibilityLabel,
    } = props;
    const palette = useConceptPalette();
    const textSize = iconSizeConst[size];
    const color = mapLegacyColor(colorMap[fontColor], palette);
    return (
        <TapGestureHandler onActivated={onPress}>
            <View>
                <Icon
                    accessible
                    accessibilityLabel={accessibilityLabel}
                    name={name}
                    color={color}
                    style={[{ minWidth: textSize }, styles.textCenter, style]}
                    size={textSize}
                />
            </View>
        </TapGestureHandler>
    );
}

export default function IconButton(props: IIconButtonProps) {
    const {
        sizeType = 'normal',
        fontColor = 'normal',
        style,
        color,
        onPress,
        accessibilityLabel,
        disabled,
        hitSlop,
        ...iconProps
    } = props;
    const palette = useConceptPalette();
    const size = iconSizeConst[sizeType];

    const iconNode = (
        <Icon
            {...iconProps}
            color={color ?? mapLegacyColor(colorMap[fontColor], palette)}
            style={[{ minWidth: size }, styles.textCenter, style]}
            size={size}
        />
    );

    // 无点击行为时保持原样（纯展示图标），避免多余的可点击容器影响布局
    if (!onPress) {
        return iconNode;
    }

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ disabled: !!disabled }}
            disabled={disabled}
            hitSlop={hitSlop ?? { top: 12, bottom: 12, left: 12, right: 12 }}
            style={({ pressed }) => [
                styles.pressable,
                { opacity: pressed || disabled ? 0.5 : 1 },
            ]}
            onPress={onPress}
        >
            {iconNode}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    textCenter: {
        height: '100%',
        textAlignVertical: 'center',
    },
    pressable: {
        alignSelf: 'flex-start',
    },
});
