/**
 * 字号档位设置（小 / 标准 / 大）
 *
 * 只改文字大小、不动布局间距：放大间距最容易把固定行高的列表撑破，
 * 而字号有 ThemeText 订阅兜着，切换后当场生效、不需要重启。
 */
import ListItem from "@ft/base/listItem";
import ThemeText from "@ft/base/themeText";
import { useI18N } from "@ft/i18n";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import {
    FONT_SCALE_OPTIONS,
    fontScaleFactor,
    setFontScale,
    useFontScale,
} from "@ft/utils/textScale";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";


export default function FontSizeSetting() {
    const { t } = useI18N();
    const currentScale = useFontScale();

    return (
        <View>
            <ThemeText
                fontSize="subTitle"
                fontWeight="bold"
                style={styles.header}>
                {t("themeSettings.fontSize")}
            </ThemeText>
            <View style={styles.sectionWrapper}>
                <ListItem withHorizontalPadding>
                    <ListItem.Content>
                        <View style={styles.chipRow}>
                            {FONT_SCALE_OPTIONS.map(option => {
                                const active = option.key === currentScale;
                                return (
                                    <Pressable hitSlop={8}
                                        key={option.key}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: active }}
                                        accessibilityLabel={t(
                                            `themeSettings.fontSizeOption.${option.key}`,
                                        )}
                                        onPress={() => setFontScale(option.key)}
                                        style={({ pressed }) => [
                                            styles.chip,
                                            active && styles.chipActive,
                                            { opacity: pressed ? 0.6 : 1 },
                                        ]}>
                                        <ThemeText
                                            fontSize="description"
                                            fontWeight={
                                                active ? "semibold" : "regular"
                                            }
                                            style={
                                                active
                                                    ? styles.chipTextActive
                                                    : styles.chipText
                                            }>
                                            {t(
                                                `themeSettings.fontSizeOption.${option.key}`,
                                            )}
                                        </ThemeText>
                                    </Pressable>
                                );
                            })}
                            {/* 用实际比例做一次预览，避免用户切完才发现大小不合心意 */}
                            <ThemeText
                                fontSize="tag"
                                style={styles.preview}>
                                {t("themeSettings.fontSizePreview", {
                                    percent: Math.round(fontScaleFactor() * 100),
                                })}
                            </ThemeText>
                        </View>
                    </ListItem.Content>
                </ListItem>
            </View>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        header: {
            paddingLeft: rpx(24),
            marginTop: rpx(36),
        },
        sectionWrapper: {
            marginTop: rpx(24),
        },
        chipRow: {
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
        },
        chip: {
            paddingHorizontal: rpx(28),
            paddingVertical: rpx(12),
            borderRadius: rpx(24),
            borderWidth: 1,
            borderColor: "rgba(120,90,60,0.18)",
            marginRight: rpx(16),
        },
        chipActive: {
            backgroundColor: "rgba(223,123,69,0.16)",
            borderColor: "#DF7B45",
        },
        chipText: {
            opacity: 0.82,
        },
        chipTextActive: {
            color: "#C2612A",
        },
        preview: {
            marginLeft: rpx(4),
            opacity: 0.6,
        },
    }),
);
