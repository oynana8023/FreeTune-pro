import Text from "@ft/base/appText";
import Icon, { IIconName } from "@ft/base/icon";
import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { hidePanel, showPanel } from "@ft/components/panels/usePanel";
import lyricManager from "@ft/core/lyricManager";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import PersistStatus from "@ft/utils/persistStatus";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";


import Config, { useAppConfig } from "@/compat/appConfig";
import TrackPlayer from "@/compat/trackPlayer";
import { floatingLyric } from "@/core/floatingLyric";

/**
 * 歌词设置面板（新布局 6 宫格）
 *
 * 字体样式 / 歌词进度 / 歌词搜索 → 已有真实面板；
 * 状态栏歌词 → 跳转到基本设置的真实开关（开关/对齐/位置都在那里）；
 * 桌面歌词 / 歌词报错 → 当前版本无对应能力，如实提示，不做假入口。
 */
export default function LyricSettings() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const currentMusic = TrackPlayer.currentMusic;
    const detailFontSize = PersistStatus.get("lyric.detailFontSize") ?? 1;
    const showStatusBarLyric = useAppConfig("floatingLyric.enabled");

    const cell = (
        key: string,
        icon: IIconName,
        label: string,
        onPress: () => void,
    ) => (
        <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityLabel={label}
            onPress={onPress}
            style={({ pressed }) => [
                styles.cell,
                { opacity: pressed ? 0.6 : 1 },
            ]}>
            <View
                style={[
                    styles.iconBox,
                    { backgroundColor: palette.accentSoft },
                ]}>
                <Icon name={icon} size={rpx(48)} color={palette.accent} />
            </View>
            <Text style={[styles.cellLabel, { color: palette.text }]}>
                {label}
            </Text>
        </Pressable>
    );

    const items = [
        cell(
            "desktop",
            showStatusBarLyric ? "check-circle" : "album-outline",
            showStatusBarLyric
            ? t("lyricSettings.toggleOff")
            : t("lyricSettings.toggleOn"),
            async () => {
                if (showStatusBarLyric) {
                    floatingLyric.disable();
                    Toast.success(t("lyricSettings.closed"));
                } else {
                    // 开启即解锁（锁定态下浮层按键全隐藏，用户会以为开关失效）
                    Config.setConfig("floatingLyric.desktop.locked", false);
                    // 上游 enable 自带权限检查：无悬浮窗权限时会发事件让 UI 引导授权
                    await floatingLyric.enable();
                    Toast.success(t("lyricSettings.opened"));
                }
            },
        ),
        cell("style", "cog-8-tooth", t("lyricSettings.style"), () =>
            showPanel("DesktopLyricStyle"),
        ),
        cell("font", "font-size", t("lyricSettings.font"), () =>
            showPanel("SetFontSize", {
                defaultSelect: detailFontSize ?? 1,
                onSelectChange(value) {
                    PersistStatus.set("lyric.detailFontSize", value);
                },
            }),
        ),
        cell("progress", "arrows-left-right", t("lyricSettings.progress"), () => {
            if (currentMusic) {
                showPanel("SetLyricOffset", {
                    musicItem: currentMusic,
                    onSubmit(offset) {
                        lyricManager.updateLyricOffset(currentMusic, offset);
                        hidePanel();
                    },
                });
            }
        }),
        cell("search", "magnifying-glass", t("lyricSettings.search"), () =>
            showPanel("SearchLrc", { musicItem: currentMusic }),
        ),
        cell("error", "exclamation-circle", t("lyricSettings.report"), () =>
            Toast.warn(t("lyricSettings.reportHint")),
        ),
    ];

    return (
        <PanelBase
            height={rpx(640)}
            keyboardAvoidBehavior="none"
            renderBody={() => (
                <View style={styles.body}>
                    <PanelHeader title={t("lyricSettings.title")} hideButtons />
                    <View style={styles.grid}>{items}</View>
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
    grid: {
        width: "100%",
        flexDirection: "row",
        flexWrap: "wrap",
        paddingHorizontal: rpx(24),
        paddingTop: rpx(16),
    },
    cell: {
        width: "33.33%",
        alignItems: "center",
        paddingVertical: rpx(24),
    },
    iconBox: {
        width: rpx(108),
        height: rpx(108),
        borderRadius: rpx(28),
        alignItems: "center",
        justifyContent: "center",
    },
    cellLabel: {
        fontSize: rpx(24),
        marginTop: rpx(16),
    },
    }),
);
