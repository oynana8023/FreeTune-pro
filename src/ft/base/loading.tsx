import ThemeText from '@ft/base/themeText';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

interface ILoadingProps {
    text?: string;
    showText?: boolean;
    height?: number;
    color?: string;
}
export default function Loading(props: ILoadingProps) {
    const { showText = true, height, text, color } = props;
    const palette = useConceptPalette();
    const { t } = useI18N();

    return (
        <View style={[style.wrapper, { height }]}>
            <ActivityIndicator animating color={color ?? palette.text} />
            {showText ? (
                <ThemeText
                    color={color}
                    fontSize="title"
                    fontWeight="semibold"
                    style={style.text}
                >
                    {text ?? t('common.loading')}
                </ThemeText>
            ) : null}
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            width: '100%',
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
        },
        text: {
            marginTop: rpx(48),
        },
    }),
);
