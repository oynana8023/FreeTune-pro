import IconTextButton from "@ft/base/iconTextButton";
import ThemeText from "@ft/base/themeText";
import { useI18N } from "@ft/i18n";
import repeatModeConst from "@ft/tokens/repeatModeConst";
import delay from "@ft/utils/delay";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { StyleSheet, View } from "react-native";

import TrackPlayer, { usePlayList, useRepeatMode } from "@/compat/trackPlayer";

/**
 * 播放列表面板头部（新布局）
 *
 * 左：当前播放 + 副标题；右：循环 / 清空 / 收起。
 */
export default function Header() {
    const repeatMode = useRepeatMode();
    const playList = usePlayList();
    const { t } = useI18N();

    return (
        <View style={style.wrapper}>
            <View style={style.titleGroup}>
                <ThemeText
                    style={style.headerText}
                    fontSize="title"
                    fontWeight="bold">
                    {t("panel.playList.title")}
                </ThemeText>
                <ThemeText
                    style={style.subtitle}
                    fontSize="description"
                    fontColor="textSecondary">
                    {t("playList.headerTitle", { count: playList.length })}
                </ThemeText>
            </View>

            <View style={style.actions}>
                <IconTextButton
                    onPress={() => {
                        setTimeout(async () => {
                            await delay(20, false);
                            TrackPlayer.toggleRepeatMode();
                        });
                    }}
                    icon={repeatModeConst[repeatMode].icon}
                />
                <IconTextButton
                    icon="trash-outline"
                    onPress={() => TrackPlayer.clearPlayList()}
                />
            </View>
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: rpx(750),
        height: rpx(120),
        paddingHorizontal: rpx(32),
        marginTop: rpx(12),
        marginBottom: rpx(8),
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    titleGroup: {
        flex: 1,
    },
    headerText: {},
    subtitle: {
        marginTop: rpx(6),
    },
    actions: {
        flexDirection: "row",
        alignItems: "center",
    },
    }),
);
