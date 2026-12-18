import { useConceptPalette } from '@ft/tokens/conceptTokens';
import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

interface IDividerProps {
    vertical?: boolean;
    style?: StyleProp<ViewStyle>;
}
export default function Divider(props: IDividerProps) {
    const { vertical, style } = props;
    const palette = useConceptPalette();

    return (
        <View
            style={[
                vertical ? css.dividerVertical : css.divider,
                {
                    backgroundColor: palette.divider,
                },
                style,
            ]}
        />
    );
}

const css = StyleSheet.create({
    divider: {
        width: '100%',
        height: 1,
    },
    dividerVertical: {
        height: '100%',
        width: 1,
    },
});
