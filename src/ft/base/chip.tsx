import IconButton from '@ft/base/iconButton';
import ThemeText from '@ft/base/themeText';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, ViewStyle } from 'react-native';

interface IChipProps {
    containerStyle?: StyleProp<ViewStyle>;
    children?: ReactNode;
    onPress?: () => void;
    onClose?: () => void;
}
export default function Chip(props: IChipProps) {
    const { containerStyle, children, onPress, onClose } = props;
    const palette = useConceptPalette();

    return (
        <Pressable
            hitSlop={8}
            onPress={onPress}
            style={[
                styles.container,
                {
                    backgroundColor: palette.surfaceMuted,
                },
                containerStyle,
            ]}
        >
            {typeof children === 'string' ? (
                <ThemeText fontSize="subTitle" numberOfLines={1}>
                    {children}
                </ThemeText>
            ) : (
                children
            )}
            <IconButton
                onPress={onClose}
                name="x-mark"
                sizeType="small"
                style={styles.icon}
            />
        </Pressable>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            height: rpx(56),
            paddingHorizontal: rpx(18),
            borderRadius: rpx(28),
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
        },
        icon: {
            marginLeft: rpx(8),
        },
    }),
);
