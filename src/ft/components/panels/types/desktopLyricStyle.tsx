import ListItem from "@ft/base/listItem";
import Slider from "@ft/base/slider";
import ThemeSwitch from "@ft/base/switch";
import ThemeText from "@ft/base/themeText";
import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { hidePanel, showPanel } from "@ft/components/panels/usePanel";
import useColors from "@ft/hooks/useColors";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Color from "color";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";

import Config from "@/compat/appConfig";

/**
 * 桌面歌词样式面板
 *
 * 【改为操作上游悬浮歌词】我们自研的桌面歌词卡已下线，桌面歌词只剩上游
 * `core/floatingLyric` 那一套，所以这里写的必须是它的配置项：
 * textColor / floatingLyric.desktop.fontSize / floatingLyric.desktop.backgroundOpacity。
 * 写配置即生效（上游订阅了这几个 key，变更会同步给原生浮层），不再另调原生方法。
 */
export default function DesktopLyricStyle() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const colors = useColors();

    const [color, setColor] = useState<string>(
        Config.getConfig<string>("floatingLyric.textColor") ?? "#FFE7BC",
    );
    const [fontSize, setFontSize] = useState<number>(
        Config.getConfig<number>("floatingLyric.desktop.fontSize") ?? 18,
    );
    const [opacity, setOpacity] = useState<number>(
        Config.getConfig<number>("floatingLyric.desktop.backgroundOpacity") ??
            0.55,
    );
    const [showTranslation, setShowTranslation] = useState<boolean>(
        !!Config.getConfig("lyric.showTranslation"),
    );

    return (
        <PanelBase
            height={rpx(660)}
            keyboardAvoidBehavior="none"
            renderBody={() => (
                <View style={styles.body}>
                    <PanelHeader title={t("panel.desktopLyricStyle.title")} />
                    <View style={styles.content}>
                        {/* 歌词颜色 */}
                        <ListItem
                            withHorizontalPadding
                            onPress={() => {
                                hidePanel();
                                showPanel("ColorPicker", {
                                    defaultColor: color,
                                    closePanelWhenSelected: false,
                                    onSelected: (selected: Color) => {
                                        const hex = selected.hex().toString();
                                        setColor(hex);
                                        Config.setConfig(
                                            "floatingLyric.textColor",
                                            hex,
                                        );
                                        showPanel("DesktopLyricStyle");
                                    },
                                });
                                }}>
                            <ListItem.Content
                                title={t("panel.desktopLyricStyle.color")}
                            />
                            <View
                                style={[
                                    styles.colorSwatch,
                                    { backgroundColor: color },
                                ]}
                            />
                        </ListItem>

                        {/* 字号 */}
                        <View style={styles.sliderBlock}>
                            <ThemeText style={styles.label}>
                                {t("panel.desktopLyricStyle.fontSize")}（
                                {Math.round(fontSize)}）
                            </ThemeText>
                            <Slider
                                style={styles.slider}
                                minimumTrackTintColor={colors.primary}
                                maximumTrackTintColor={colors.placeholder}
                                thumbTintColor={colors.primary}
                                minimumValue={11}
                                maximumValue={32}
                                step={1}
                                value={fontSize}
                                onValueChange={val => {
                                    setFontSize(val);
                                    Config.setConfig(
                                        "floatingLyric.desktop.fontSize",
                                        val,
                                    );
                                }}
                            />
                        </View>

                        {/* 卡片透明度 */}
                        <View style={styles.sliderBlock}>
                            <ThemeText style={styles.label}>
                                {t("panel.desktopLyricStyle.opacity")}（
                                {Math.round(opacity * 100)}%）
                            </ThemeText>
                            <Slider
                                style={styles.slider}
                                minimumTrackTintColor={colors.primary}
                                maximumTrackTintColor={colors.placeholder}
                                thumbTintColor={colors.primary}
                                minimumValue={0.1}
                                maximumValue={0.9}
                                step={0.01}
                                value={opacity}
                                onValueChange={val => {
                                    setOpacity(val);
                                    Config.setConfig(
                                        "floatingLyric.desktop.backgroundOpacity",
                                        val,
                                    );
                                }}
                            />
                        </View>

                        {/* 译文 */}
                        <ListItem
                            withHorizontalPadding
                            onPress={() => {
                                const next = !showTranslation;
                                setShowTranslation(next);
                                Config.setConfig(
                                    "lyric.showTranslation",
                                    next,
                                );
                            }}>
                            <ListItem.Content
                                title={t("panel.desktopLyricStyle.dual")}
                            />
                            <ThemeSwitch
                                value={showTranslation}
                                onValueChange={val => {
                                    setShowTranslation(val);
                                    Config.setConfig(
                                        "lyric.showTranslation",
                                        val,
                                    );
                                }}
                            />
                        </ListItem>

                        <ThemeText
                            style={[
                                styles.hint,
                                { color: palette.textSecondary },
                            ]}>
                            {t("panel.desktopLyricStyle.hint")}
                        </ThemeText>
                    </View>
                </View>
            )}
        />
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        body: {
            width: "100%",
        },
        content: {
            width: "100%",
            paddingTop: rpx(16),
        },
        colorSwatch: {
            width: rpx(40),
            height: rpx(40),
            borderRadius: rpx(12),
            borderWidth: rpx(2),
            borderColor: "rgba(0,0,0,0.08)",
        },
        sliderBlock: {
            paddingHorizontal: rpx(24),
            paddingVertical: rpx(16),
        },
        label: {
            marginBottom: rpx(12),
        },
        slider: {
            width: "100%",
            height: rpx(40),
        },
        hint: {
            marginTop: rpx(24),
            marginHorizontal: rpx(24),
            fontSize: rpx(22),
            lineHeight: rpx(34),
        },
    }),
);
