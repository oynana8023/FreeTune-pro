import Text from "@ft/base/appText";
import Icon from "@ft/base/icon";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { hapticTap } from "@ft/utils/haptics";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";


import { useCurrentMusic } from "@/compat/trackPlayer";


export type TConceptTab = "discover" | "mine";

interface IProps {
    tab: TConceptTab;
    onChange: (tab: TConceptTab) => void;
    /** 中间唱片按钮：打开播放页 */
    onPlayPress: () => void;
}

/**
 * 底部导航（概念版结构）：发现 / 唱片 / 我的。
 * 参考版没有底部 Tab，全靠抽屉，这里补上主结构。
 */
export default function ConceptTabBar({ tab, onChange, onPlayPress }: IProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const currentMusic = useCurrentMusic();

    const renderItem = (
        key: TConceptTab,
        label: string,
        icon: "home-outline" | "user",
    ) => {
        const active = tab === key;
        const color = active ? palette.accent : palette.textTertiary;
        return (
            <Pressable hitSlop={8}
                key={key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={label}
                onPress={() => {
                    if (!active) {
                        hapticTap();
                    }
                    onChange(key);
                }}
                style={styles.item}>
                <Icon name={icon} size={rpx(44)} color={color} />
                <Text
                    style={[
                        styles.itemText,
                        { color },
                        active ? styles.itemTextActive : null,
                    ]}>
                    {label}
                </Text>
            </Pressable>
        );
    };

    return (
        <View
            style={[
                styles.container,
                {
                    backgroundColor: palette.tabBarBg,
                    borderTopColor: palette.divider,
                },
            ]}>
            {renderItem("discover", t("tab.discover"), "home-outline")}

            <View style={styles.centerSlot}>
                <Pressable hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t("tab.openPlayer")}
                    onPress={onPlayPress}
                    style={({ pressed }) => [
                        styles.disc,
                        {
                            backgroundColor: palette.accent,
                            shadowColor: palette.accent,
                            borderColor: palette.tabBarBg,
                            opacity: pressed ? 0.85 : 1,
                        },
                    ]}>
                    {currentMusic?.artwork ? (
                        <Image
                            source={{ uri: currentMusic.artwork }}
                            style={styles.discImage}
                        />
                    ) : (
                        <Icon
                            name="musical-note"
                            size={rpx(40)}
                            color={palette.onAccent}
                        />
                    )}
                </Pressable>
            </View>

            {renderItem("mine", t("tab.mine"), "user")}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    container: {
        height: rpx(104),
        flexDirection: "row",
        alignItems: "center",
        borderTopWidth: StyleSheet.hairlineWidth,
        paddingHorizontal: rpx(24),
    },
    item: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
    },
    itemText: {
        fontSize: rpx(20),
        marginTop: rpx(6),
    },
    itemTextActive: {
        fontWeight: "600",
    },
    centerSlot: {
        width: rpx(150),
        alignItems: "center",
        justifyContent: "center",
        // 唱片向上凸出，形成概念版的悬浮主按钮
        marginTop: -rpx(34),
    },
    disc: {
        width: rpx(104),
        height: rpx(104),
        borderRadius: rpx(52),
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderWidth: rpx(6),
        shadowOffset: { width: 0, height: rpx(8) },
        shadowOpacity: 0.32,
        shadowRadius: rpx(18),
        elevation: 12,
    },
    discImage: {
        width: "100%",
        height: "100%",
    },
    }),
);
