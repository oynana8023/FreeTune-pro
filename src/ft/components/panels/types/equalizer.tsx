/**
 * 均衡器面板
 *
 * 引擎（core/audioEffect）已就绪：可用性、频段元信息、系统预设、持久化增益全在那边，
 * 这里只负责把设备能力画成我们自己的暖阳风界面，不引入任何上游视觉组件。
 */
import Icon from "@ft/base/icon";
import Slider from "@ft/base/slider";
import ThemeSwitch from "@ft/base/switch";
import ThemeText from "@ft/base/themeText";
import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { hapticSuccess, hapticTap } from "@ft/utils/haptics";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";

import {
    audioEffect,
    useEqualizerAvailable,
    useEqualizerBands,
    useEqualizerEnabled,
    useEqualizerPreset,
    useEqualizerPresets,
} from "@/core/audioEffect";


/** millibel → "+3.0 dB"；0 也显示 +0.0，避免标签忽宽忽窄 */
function formatGain(millibel: number) {
    const db = (millibel / 100).toFixed(1);
    return `${millibel > 0 ? "+" : ""}${db} dB`;
}

/** 频段中心频率标签：1kHz 以下用 Hz，以上用 kHz */
function formatFreq(hz: number) {
    if (hz >= 1000) {
        const k = hz / 1000;
        return `${Number.isInteger(k) ? k : k.toFixed(1)}k`;
    }
    return `${Math.round(hz)}`;
}


function BandRow({ index, freq, minGain, maxGain, gain }: {
    index: number;
    freq: number;
    minGain: number;
    maxGain: number;
    gain: number;
}) {
    const palette = useConceptPalette();

    return (
        <View style={styles.bandRow}>
            <ThemeText style={[styles.bandFreq, { color: palette.textSecondary }]}>
                {formatFreq(freq)}
            </ThemeText>
            <Slider
                style={styles.bandSlider}
                value={gain}
                minimumValue={minGain}
                maximumValue={maxGain}
                step={100}
                minimumTrackTintColor={palette.accent}
                maximumTrackTintColor={palette.divider}
                thumbTintColor={palette.accent}
                onSlidingComplete={value => {
                    audioEffect.setEqualizerBandGain(index, Math.round(value));
                }}
            />
            <ThemeText style={[styles.bandGain, { color: palette.text }]}>
                {formatGain(gain)}
            </ThemeText>
        </View>
    );
}


export default function Equalizer() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const available = useEqualizerAvailable();
    const enabled = useEqualizerEnabled();
    const bands = useEqualizerBands();
    const presets = useEqualizerPresets();
    const preset = useEqualizerPreset();

    return (
        <PanelBase
            keyboardAvoidBehavior="none"
            height={rpx(600)}
            renderBody={() => (
                <>
                    <PanelHeader
                        hideButtons
                        title={t("panel.equalizer.title")}
                        renderRight={() => (available ? (
                            <ThemeSwitch
                                value={enabled}
                                onValueChange={value => {
                                    hapticTap();
                                    audioEffect.setEqualizerEnabled(value);
                                }}
                            />
                        ) : null)}
                    />
                    {!available ? (
                        <View style={styles.emptyBox}>
                            <Icon name="musical-note" size={rpx(56)} color={palette.textTertiary} />
                            <ThemeText style={[styles.emptyText, { color: palette.textSecondary }]}>
                                {t("panel.equalizer.unavailable")}
                            </ThemeText>
                        </View>
                    ) : (
                        <>
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.presetRow}
                                style={styles.presetScroll}>
                                <TouchableOpacity
                                    onPress={() => {
                                        hapticTap();
                                        audioEffect.applyEqualizerCustom();
                                    }}
                                    style={[
                                        styles.presetChip,
                                        {
                                            backgroundColor: preset === null ? palette.accent : palette.accentSoft,
                                            borderColor: palette.accent,
                                        },
                                    ]}>
                                    <ThemeText style={[
                                        styles.presetText,
                                        { color: preset === null ? palette.onAccent : palette.text },
                                    ]}>
                                        {t("panel.equalizer.custom")}
                                    </ThemeText>
                                </TouchableOpacity>
                                {presets.map(name => (
                                    <TouchableOpacity
                                        key={name}
                                        onPress={() => {
                                            hapticTap();
                                            audioEffect.applyEqualizerPreset(name);
                                        }}
                                        style={[
                                            styles.presetChip,
                                            {
                                                backgroundColor: preset === name ? palette.accent : palette.accentSoft,
                                                borderColor: palette.accent,
                                            },
                                        ]}>
                                        <ThemeText style={[
                                            styles.presetText,
                                            { color: preset === name ? palette.onAccent : palette.text },
                                        ]}>
                                            {name}
                                        </ThemeText>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                            <ScrollView
                                style={styles.bandScroll}
                                contentContainerStyle={styles.bandList}
                                showsVerticalScrollIndicator>
                                {bands.map(band => (
                                    <BandRow
                                        key={band.index}
                                        index={band.index}
                                        freq={band.centerFreq}
                                        minGain={band.minGain}
                                        maxGain={band.maxGain}
                                        gain={band.gain}
                                    />
                                ))}
                            </ScrollView>
                            <View style={styles.footer}>
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel={t("panel.equalizer.reset")}
                                    style={[styles.resetButton, { borderColor: palette.divider }]}
                                    onPress={() => {
                                        hapticSuccess();
                                        audioEffect.resetEqualizer();
                                    }}>
                                    <ThemeText style={[styles.resetText, { color: palette.textSecondary }]}>
                                        {t("panel.equalizer.reset")}
                                    </ThemeText>
                                </TouchableOpacity>
                            </View>
                        </>
                    )}
                </>
            )}
        />
    );
}


const styles = responsiveStyles(() =>
    StyleSheet.create({
    presetScroll: {
        flexGrow: 0,
        marginTop: rpx(8),
    },
    presetRow: {
        paddingHorizontal: rpx(24),
        paddingVertical: rpx(12),
        gap: rpx(12),
        alignItems: "center",
    },
    presetChip: {
        paddingHorizontal: rpx(20),
        paddingVertical: rpx(10),
        borderRadius: rpx(24),
        borderWidth: rpx(2),
    },
    presetText: {
        fontSize: rpx(24),
    },
    bandScroll: {
        flex: 1,
    },
    bandList: {
        paddingHorizontal: rpx(24),
        paddingBottom: rpx(8),
    },
    bandRow: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: rpx(72),
    },
    bandFreq: {
        width: rpx(76),
        fontSize: rpx(22),
    },
    bandSlider: {
        flex: 1,
        height: rpx(44),
    },
    bandGain: {
        width: rpx(110),
        textAlign: "right",
        fontSize: rpx(22),
    },
    footer: {
        paddingHorizontal: rpx(24),
        paddingBottom: rpx(20),
        paddingTop: rpx(4),
        alignItems: "center",
    },
    resetButton: {
        paddingHorizontal: rpx(28),
        paddingVertical: rpx(12),
        borderRadius: rpx(24),
        borderWidth: rpx(1),
    },
    resetText: {
        fontSize: rpx(24),
    },
    emptyBox: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: rpx(40),
    },
    emptyText: {
        marginTop: rpx(20),
        fontSize: rpx(26),
        textAlign: "center",
    },
    }),
);
