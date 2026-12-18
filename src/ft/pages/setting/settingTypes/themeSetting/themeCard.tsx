import Image from '@ft/base/image';
import ThemeText from '@ft/base/themeText';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

interface IThemeCardProps {
    selected?: boolean;
    preview?: string;
    onPress?: () => void;
    title?: string;
}
export default function ThemeCard(props: IThemeCardProps) {
    const { selected, preview, onPress, title } = props;

    const isPreviewColor = preview?.startsWith('#') ? true : false;

    const palette = useConceptPalette();
    // 边框宽度/线型是静态的进 StyleSheet，只有描边颜色随主题主色变
    const selectedBorder = useMemo(
        () => ({ borderColor: palette.accent }),
        [palette.accent],
    );

    return (
        <View>
            <Pressable
                hitSlop={8}
                accessibilityRole="radio"
                accessibilityState={{ selected: !!selected }}
                accessibilityLabel={title}
                onPress={onPress}
                style={[
                    styles.borderContainer,
                    selected ? [styles.borderSelected, selectedBorder] : null,
                ]}
            >
                <View
                    style={[
                        styles.container,
                        isPreviewColor
                            ? {
                                  backgroundColor: preview,
                              }
                            : null,
                    ]}
                >
                    {isPreviewColor ? null : (
                        <Image
                            style={styles.image}
                            uri={preview}
                            emptySrc={ImgAsset.add}
                        />
                    )}
                </View>
            </Pressable>
            <ThemeText
                numberOfLines={1}
                fontSize="subTitle"
                style={styles.title}
                fontColor={selected ? 'primary' : 'text'}
            >
                {title}
            </ThemeText>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        borderSelected: {
            borderWidth: 2,
            borderStyle: 'solid',
        },
        borderContainer: {
            width: rpx(160),
            height: rpx(160),
            borderRadius: rpx(24),
            marginRight: rpx(24),
            justifyContent: 'center',
            alignItems: 'center',
        },
        container: {
            width: rpx(136),
            height: rpx(136),
            borderRadius: rpx(12),
        },
        title: {
            textAlign: 'center',
            marginTop: rpx(12),
            width: rpx(160),
        },
        image: {
            width: '100%',
            height: '100%',
            borderRadius: rpx(12),
        },
    }),
);
