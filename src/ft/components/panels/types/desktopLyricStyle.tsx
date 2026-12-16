import Icon from "@ft/base/icon";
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
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import Config from "@/compat/appConfig";
import {
    DESKTOP_FONT_SIZE_STEPS,
    STATUS_BAR_FONT_SIZE_STEPS,
    floatingLyric,
    resolveFontSize,
} from "@/core/floatingLyric";

/** 悬浮歌词形态：桌面歌词卡（可拖拽） / 状态栏条（贴顶部一条） */
type LyricMode = "desktop" | "statusBar";

/** 状态栏条的快捷位置（整屏归一化，0 = 顶部），与 core 的 positionY 值域一致 */
const QUICK_POSITIONS = [
    { key: "top", value: 0 },
    { key: "middle", value: 0.5 },
    { key: "bottom", value: 0.92 },
] as const;

/** 快捷位置对应的文案 key（写字面量，`t()` 才能做键名类型校验） */
const POSITION_LABEL_KEYS = {
    top: "panel.desktopLyricStyle.position.top",
    middle: "panel.desktopLyricStyle.position.middle",
    bottom: "panel.desktopLyricStyle.position.bottom",
} as const;

/**
 * 悬浮歌词设置面板（唯一入口）
 *
 * 【历史】这里原本只有「外观」四项；另有一套遗留的
 * `widgets/overlays/FloatingLyricSettingsPanel` 挂在原生齿轮事件上，
 * 两套 UI 操作同一批 config key，看起来像两个功能，选项也不一致。
 * 现已合并到本面板：显示开关 / 显示方式 / 位置 / 锁定 / 外观 全在这里，
 * 原生齿轮事件也改指本面板（见 app/bootstrap/floatingLyricHandlers.ts）。
 *
 * 【写入规则】除开关外都直接写 config —— core 订阅了这些 key 并同步给原生浮层；
 * 开关必须走 core 的 enable/disable（带权限检查与事件引导），不能只写 config。
 * 桌面形态与状态栏形态的字号 / 透明度 / 位置是各自独立的 key，切形态读对应一组。
 */
export default function DesktopLyricStyle() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const colors = useColors();

    const [enabled, setEnabled] = useState<boolean>(
        !!Config.getConfig("floatingLyric.enabled"),
    );
    const [mode, setMode] = useState<LyricMode>(
        Config.getConfig("floatingLyric.mode") === "statusBar"
            ? "statusBar"
            : "desktop",
    );
    /** 字号档位表：跟着当前形态走，滑块与原生共用同一份 */
    const steps =
        mode === "desktop"
            ? DESKTOP_FONT_SIZE_STEPS
            : STATUS_BAR_FONT_SIZE_STEPS;
    const [color, setColor] = useState<string>(
        Config.getConfig<string>("floatingLyric.textColor") ?? "#FFE7BC",
    );

    // 字号 / 透明度 / 位置：按形态取各自的 key
    const sizeKey =
        mode === "desktop"
            ? "floatingLyric.desktop.fontSize"
            : "floatingLyric.statusBar.fontSize";
    const opacityKey =
        mode === "desktop"
            ? "floatingLyric.desktop.backgroundOpacity"
            : "floatingLyric.statusBar.backgroundOpacity";
    const positionKey =
        mode === "desktop"
            ? "floatingLyric.desktop.positionY"
            : "floatingLyric.statusBar.positionY";

    const [fontSize, setFontSize] = useState<number>(
        Config.getConfig<number>(sizeKey) ?? (mode === "desktop" ? 18 : 14),
    );
    const [opacity, setOpacity] = useState<number>(
        Config.getConfig<number>(opacityKey) ?? 0.55,
    );
    const [positionY, setPositionY] = useState<number>(
        Config.getConfig<number>(positionKey) ?? 0,
    );
    const [locked, setLocked] = useState<boolean>(
        !!Config.getConfig("floatingLyric.desktop.locked"),
    );
    const [showTranslation, setShowTranslation] = useState<boolean>(
        !!Config.getConfig("lyric.showTranslation"),
    );

    /** 切形态：读新形态的私有值覆盖滑块状态，避免滑杆停在旧形态的数值上 */
    const switchMode = (next: LyricMode) => {
        setMode(next);
        Config.setConfig("floatingLyric.mode", next);
        const nextSize =
            next === "desktop"
                ? "floatingLyric.desktop.fontSize"
                : "floatingLyric.statusBar.fontSize";
        const nextOpacity =
            next === "desktop"
                ? "floatingLyric.desktop.backgroundOpacity"
                : "floatingLyric.statusBar.backgroundOpacity";
        const nextPosition =
            next === "desktop"
                ? "floatingLyric.desktop.positionY"
                : "floatingLyric.statusBar.positionY";
        setFontSize(
            Config.getConfig<number>(nextSize) ??
                (next === "desktop" ? 18 : 14),
        );
        setOpacity(Config.getConfig<number>(nextOpacity) ?? 0.55);
        setPositionY(Config.getConfig<number>(nextPosition) ?? 0);
        // 已开着浮层时重新 apply 一次，让原生按新形态重建
        if (Config.getConfig("floatingLyric.enabled")) {
            floatingLyric.enable().catch(() => {});
        }
    };

    const toggleEnabled = async (next: boolean) => {
        setEnabled(next);
        try {
            if (next) {
                // 开启即解锁：锁定态下浮层按键不可点，开关本身就是用户意图
                Config.setConfig("floatingLyric.desktop.locked", false);
                setLocked(false);
                await floatingLyric.enable();
            } else {
                floatingLyric.disable();
            }
        } catch {
            // 权限缺失时 core 已发事件引导授权，这里只把开关显示回真实值
            setEnabled(!!Config.getConfig("floatingLyric.enabled"));
        }
    };

    /** 分组标题：字段多，靠它把「显示 / 位置 / 外观」分开 */
    const sectionTitle = (text: string) => (
        <ThemeText style={[styles.groupTitle, { color: palette.textTertiary }]}>
            {text}
        </ThemeText>
    );

    return (
        <PanelBase
            height={rpx(900)}
            keyboardAvoidBehavior="none"
            renderBody={() => (
                <View style={styles.body}>
                    <PanelHeader title={t("panel.desktopLyricStyle.title")} />
                    <ScrollView
                        style={styles.scroll}
                        contentContainerStyle={styles.content}
                        showsVerticalScrollIndicator={false}>
                        {sectionTitle(
                            t("panel.desktopLyricStyle.groupDisplay"),
                        )}

                        {/* 显示开关 */}
                        <ListItem
                            withHorizontalPadding
                            onPress={() => {
                                void toggleEnabled(!enabled);
                            }}>
                            <ListItem.Content
                                title={t("panel.desktopLyricStyle.enabled")}
                            />
                            <ThemeSwitch
                                value={enabled}
                                onValueChange={next => {
                                    void toggleEnabled(next);
                                }}
                            />
                        </ListItem>

                        {/* 显示方式：两种形态二选一 */}
                        {(
                            [
                                {
                                    key: "desktop" as LyricMode,
                                    label: t(
                                        "panel.desktopLyricStyle.modeDesktop",
                                    ),
                                    desc: t(
                                        "panel.desktopLyricStyle.modeDesktopHint",
                                    ),
                                },
                                {
                                    key: "statusBar" as LyricMode,
                                    label: t(
                                        "panel.desktopLyricStyle.modeStatusBar",
                                    ),
                                    desc: t(
                                        "panel.desktopLyricStyle.modeStatusBarHint",
                                    ),
                                },
                            ] as const
                        ).map(item => (
                            <ListItem
                                key={item.key}
                                withHorizontalPadding
                                onPress={() => switchMode(item.key)}>
                                <ListItem.Content
                                    title={item.label}
                                    description={item.desc}
                                />
                                {mode === item.key ? (
                                    <Icon
                                        name="check"
                                        size={rpx(32)}
                                        color={palette.accent}
                                    />
                                ) : null}
                            </ListItem>
                        ))}

                        {/* 位置：状态栏条才有纵向位置，桌面卡片靠拖拽 */}
                        {mode === "statusBar" ? (
                            <>
                                {sectionTitle(
                                    t("panel.desktopLyricStyle.groupPosition"),
                                )}
                                <View style={styles.chipRow}>
                                    {QUICK_POSITIONS.map(p => {
                                        const active =
                                            Math.abs(positionY - p.value) <
                                            0.02;
                                        return (
                                            <Pressable hitSlop={8}
                                                key={p.key}
                                                accessibilityRole="button"
                                                accessibilityLabel={t(
                                                    POSITION_LABEL_KEYS[p.key],
                                                )}
                                                onPress={() => {
                                                    setPositionY(p.value);
                                                    Config.setConfig(
                                                        positionKey,
                                                        p.value,
                                                    );
                                                }}
                                                style={({ pressed }) => [
                                                    styles.chip,
                                                    {
                                                        borderColor:
                                                            palette.divider,
                                                        backgroundColor: active
                                                            ? palette.accentSoft
                                                            : palette.surface,
                                                        opacity: pressed
                                                            ? 0.7
                                                            : 1,
                                                    },
                                                ]}>
                                                <ThemeText
                                                    style={[
                                                        styles.chipText,
                                                        {
                                                            color: active
                                                                ? palette.accent
                                                                : palette.textSecondary,
                                                        },
                                                    ]}>
                                                    {t(
                                                        POSITION_LABEL_KEYS[
                                                            p.key
                                                        ],
                                                    )}
                                                </ThemeText>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                                <View style={styles.sliderBlock}>
                                    <ThemeText style={styles.label}>
                                        {t(
                                            "panel.desktopLyricStyle.positionFine",
                                        )}
                                    </ThemeText>
                                    <Slider
                                        style={styles.slider}
                                        minimumTrackTintColor={colors.primary}
                                        maximumTrackTintColor={
                                            colors.placeholder
                                        }
                                        thumbTintColor={colors.primary}
                                        minimumValue={0}
                                        maximumValue={1}
                                        step={0.01}
                                        value={positionY}
                                        onValueChange={val => {
                                            setPositionY(val);
                                            Config.setConfig(positionKey, val);
                                        }}
                                    />
                                </View>
                            </>
                        ) : null}

                        {/* 锁定：桌面卡片可锁；状态栏条恒锁定，只做说明 */}
                        {mode === "desktop" ? (
                            <ListItem
                                withHorizontalPadding
                                onPress={() => {
                                    const next = !locked;
                                    setLocked(next);
                                    Config.setConfig(
                                        "floatingLyric.desktop.locked",
                                        next,
                                    );
                                }}>
                                <ListItem.Content
                                    title={t("panel.desktopLyricStyle.locked")}
                                    description={t(
                                        "panel.desktopLyricStyle.lockedHint",
                                    )}
                                />
                                <ThemeSwitch
                                    value={locked}
                                    onValueChange={next => {
                                        setLocked(next);
                                        Config.setConfig(
                                            "floatingLyric.desktop.locked",
                                            next,
                                        );
                                    }}
                                />
                            </ListItem>
                        ) : (
                            // 状态栏条恒锁定：开关置灰，点了不做事（避免“看似能解锁”）
                            <ListItem withHorizontalPadding>
                                <ListItem.Content
                                    title={t("panel.desktopLyricStyle.locked")}
                                    description={t(
                                        "panel.desktopLyricStyle.lockedAlwaysOn",
                                    )}
                                />
                                <View pointerEvents="none">
                                    <ThemeSwitch value disabled />
                                </View>
                            </ListItem>
                        )}

                        {sectionTitle(
                            t("panel.desktopLyricStyle.groupAppearance"),
                        )}

                        {/* 歌词颜色 */}
                        <ListItem
                            withHorizontalPadding
                            onPress={() => {
                                hidePanel();
                                showPanel("ColorPicker", {
                                    defaultColor: color,
                                    closePanelWhenSelected: false,
                                    onSelected: (selected: Color) => {
                                        const hex = selected
                                            .hex()
                                            .toString();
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
                                    {
                                        backgroundColor: color,
                                        borderColor: palette.divider,
                                    },
                                ]}
                            />
                        </ListItem>

                        {/* 字号：两种形态各有自己的档位表，滑动值吸附到档位，
                            避免「面板显示 15、原生实际 14」这种看得见却不对数的错位 */}
                        <View style={styles.sliderBlock}>
                            <ThemeText style={styles.label}>
                                {t("panel.desktopLyricStyle.fontSize")}（
                                {resolveFontSize(fontSize, steps)}）
                            </ThemeText>
                            <Slider
                                style={styles.slider}
                                minimumTrackTintColor={colors.primary}
                                maximumTrackTintColor={colors.placeholder}
                                thumbTintColor={colors.primary}
                                minimumValue={Math.min(...steps)}
                                maximumValue={Math.max(...steps)}
                                step={1}
                                value={resolveFontSize(fontSize, steps)}
                                onValueChange={val => {
                                    const snapped = resolveFontSize(
                                        val,
                                        steps,
                                    );
                                    setFontSize(snapped);
                                    Config.setConfig(sizeKey, snapped);
                                }}
                            />
                        </View>

                        {/* 背景透明度 */}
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
                                minimumValue={0}
                                maximumValue={0.9}
                                step={0.01}
                                value={opacity}
                                onValueChange={val => {
                                    setOpacity(val);
                                    Config.setConfig(opacityKey, val);
                                }}
                            />
                        </View>

                        {/* 译文 */}
                        <ListItem
                            withHorizontalPadding
                            onPress={() => {
                                const next = !showTranslation;
                                setShowTranslation(next);
                                Config.setConfig("lyric.showTranslation", next);
                            }}>
                            <ListItem.Content
                                title={t("panel.desktopLyricStyle.dual")}
                                description={t(
                                    "panel.desktopLyricStyle.dualHint",
                                )}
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
                    </ScrollView>
                </View>
            )}
        />
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        body: {
            width: "100%",
            flex: 1,
        },
        scroll: {
            width: "100%",
            flex: 1,
        },
        content: {
            width: "100%",
            paddingTop: rpx(8),
            paddingBottom: rpx(24),
        },
        groupTitle: {
            fontSize: rpx(22),
            paddingHorizontal: rpx(32),
            paddingTop: rpx(16),
            paddingBottom: rpx(6),
        },
        chipRow: {
            flexDirection: "row",
            paddingHorizontal: rpx(32),
            gap: rpx(12),
            paddingBottom: rpx(4),
        },
        chip: {
            flex: 1,
            height: rpx(64),
            borderRadius: rpx(32),
            borderWidth: StyleSheet.hairlineWidth,
            alignItems: "center",
            justifyContent: "center",
        },
        chipText: {
            fontSize: rpx(24),
        },
        colorSwatch: {
            width: rpx(40),
            height: rpx(40),
            borderRadius: rpx(12),
            borderWidth: rpx(2),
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
            marginTop: rpx(16),
            marginHorizontal: rpx(24),
            fontSize: rpx(22),
            lineHeight: rpx(34),
        },
    }),
);
