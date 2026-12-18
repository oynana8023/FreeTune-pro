import Slider from '@ft/base/slider';
import ThemeText from '@ft/base/themeText';
import PanelBase from '@ft/components/panels/base/panelBase';
import PanelHeader from '@ft/components/panels/base/panelHeader';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

interface IProps {
    defaultSelect?: number;
    /** 点击回调 */
    onSelectChange: (value: number) => void;
}

export default function SetFontSize(props: IProps) {
    const { defaultSelect, onSelectChange } = props ?? {};
    const palette = useConceptPalette();
    const i18n = useI18N();
    const [selected, setSelected] = useState(defaultSelect ?? 1);

    return (
        <PanelBase
            height={rpx(520)}
            keyboardAvoidBehavior="none"
            renderBody={() => (
                <>
                    <PanelHeader
                        title={i18n.t('panel.setFontSize.title')}
                        hideButtons
                    />
                    <View style={styles.container}>
                        <Slider
                            style={styles.sliderContainer}
                            thumbTintColor={palette.accent}
                            minimumTrackTintColor={palette.accent}
                            value={selected}
                            step={1}
                            onValueChange={val => {
                                setSelected(val);
                                onSelectChange?.(val);
                            }}
                            minimumValue={0}
                            maximumValue={3}
                        />
                        <ThemeText style={styles.label}>
                            {i18n.t('panel.setFontSize.small')}
                        </ThemeText>
                        <ThemeText style={[styles.label, styles.label1]}>
                            {i18n.t('panel.setFontSize.standard')}
                        </ThemeText>
                        <ThemeText style={[styles.label, styles.label2]}>
                            {i18n.t('panel.setFontSize.large')}
                        </ThemeText>
                        <ThemeText style={[styles.label, styles.label3]}>
                            {i18n.t('panel.setFontSize.extraLarge')}
                        </ThemeText>
                    </View>
                </>
            )}
        />
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        header: {
            width: '100%',
            flexDirection: 'row',
            padding: rpx(24),
        },
        container: {
            flex: 1,
            paddingHorizontal: rpx(24),
            width: '100%',
            marginTop: rpx(88),
        },
        sliderContainer: {
            height: rpx(80),
        },
        label: {
            position: 'absolute',
            top: rpx(80),
            width: rpx(72),
            textAlign: 'center',
            left: rpx(24),
            opacity: 0.5,
        },
        label1: {
            left: rpx(234),
        },
        label2: {
            left: rpx(442),
        },
        label3: {
            left: rpx(646),
        },
    }),
);
