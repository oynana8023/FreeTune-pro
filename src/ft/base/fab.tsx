import Icon, { IIconName } from '@ft/base/icon';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { iconSizeConst } from '@ft/tokens/uiConst';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';

interface IFabProps {
    icon?: IIconName;
    onPress?: () => void;
    /** 图标按钮没有文字，必须显式提供读屏文案 */
    accessibilityLabel?: string;
}
export default function Fab(props: IFabProps) {
    const { icon, onPress, accessibilityLabel } = props;

    const palette = useConceptPalette();

    return (
        <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            onPress={onPress}
            style={[
                styles.container,
                {
                    backgroundColor: palette.surfacePanel,
                    shadowColor: palette.shadow,
                },
            ]}
        >
            {icon ? (
                <Icon
                    name={icon}
                    color={palette.text}
                    size={iconSizeConst.normal}
                />
            ) : null}
        </Pressable>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            width: rpx(108),
            height: rpx(108),
            borderRadius: rpx(54),
            position: 'absolute',
            zIndex: 10010,
            right: rpx(36),
            bottom: rpx(72),
            justifyContent: 'center',
            alignItems: 'center',
            shadowOffset: {
                width: 0,
                height: 5,
            },
            shadowOpacity: 0.34,
            shadowRadius: 6.27,

            elevation: 10,
        },
    }),
);
