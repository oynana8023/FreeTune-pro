import Divider from "@ft/base/divider";
import FastImage from "@ft/base/fastImage";
import { IIconName } from "@ft/base/icon";
import ListItem from "@ft/base/listItem";
import ThemeText from "@ft/base/themeText";
import PanelBase from "@ft/components/panels/base/panelBase";
import { hidePanel } from "@ft/components/panels/usePanel";
import desktopLyricBridge from "@ft/core/desktopLyricBridge";
import lyricManager from "@ft/core/lyricManager";
import { useI18N } from "@ft/i18n";
import LyricUtil from "@ft/native/lyricUtil";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { ImgAsset } from "@ft/tokens/assetsConst";
import { iconSizeConst } from "@ft/tokens/uiConst";
import { readAsStringAsync } from "@ft/utils/fileSystemShim";
import { errorLog } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import { getDocumentAsync } from "expo-document-picker";
import React from "react";
import { StyleSheet, View } from "react-native";
import { FlatList } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import Config from "@/compat/appConfig";


interface IMusicItemLyricOptionsProps {
    /** 歌曲信息 */
    musicItem: IMusic.IMusicItem;
}

const ITEM_HEIGHT = rpx(96);

interface IOption {
    icon: IIconName;
    title: string;
    onPress?: () => void;
    show?: boolean;
}

export default function MusicItemLyricOptions(
    props: IMusicItemLyricOptionsProps,
) {
    const { musicItem } = props ?? {};

    const safeAreaInsets = useSafeAreaInsets();
    const { t } = useI18N();
    const navigate = useNavigate();

    // 搜索某个歌手 / 专辑：跳到搜索页自动带关键词并定位到对应标签
    const searchMedia = (keyword: string, type: ICommon.SupportMediaType) => {
        if (!keyword) return;
        hidePanel();
        navigate(ROUTE_PATH.SEARCH_PAGE, { keyword, type });
    };
    const firstArtist =
        String(musicItem?.artist ?? "").split(/[、,，/]/)[0]?.trim() ?? "";

    const options: IOption[] = [
        {
            icon: "user",
            show: !!firstArtist,
            title: t("panel.musicItemLyricOptions.author", { artist: musicItem.artist }),
            onPress: () => searchMedia(firstArtist, "artist"),
        },
        {
            icon: "album-outline",
            show: !!musicItem.album,
            title: t("panel.musicItemLyricOptions.album", { album: musicItem.album }),
            onPress: () => searchMedia(String(musicItem.album), "album"),
        },
        {
            icon: "lyric", title: t("panel.musicItemLyricOptions.toggleDesktopLyric", {
                status: Config.getConfig("lyric.showStatusBarLyric")
                    ? t("panel.musicItemLyricOptions.disableDesktopLyric")
                    : t("panel.musicItemLyricOptions.enableDesktopLyric"),
            }),
            async onPress() {
                const showStatusBarLyric = Config.getConfig("lyric.showStatusBarLyric");
                if (!showStatusBarLyric) {
                    const enabled = await desktopLyricBridge.enable();
                    if (enabled) {
                        Toast.success(t("panel.musicItemLyricOptions.desktopLyricEnabled"));
                    } else {
                        LyricUtil.requestSystemAlertPermission().finally(() => {
                            Toast.warn(t("panel.musicItemLyricOptions.desktopLyricPermissionError"));
                        });
                    }
                } else {
                    desktopLyricBridge.disable();
                    Toast.success(t("panel.musicItemLyricOptions.desktopLyricDisabled"));
                }
                hidePanel();
            },
        },
        {
            icon: "arrow-up-tray",
            title: t("panel.musicItemLyricOptions.uploadLocalLyric"),
            async onPress() {
                try {
                    const result = await getDocumentAsync({
                        copyToCacheDirectory: true,
                    });
                    if (result.canceled) {
                        return;
                    }
                    const pickedDoc = result.assets?.[0]?.uri;
                    if (!pickedDoc) {
                        return;
                    }
                    const lyricContent = await readAsStringAsync(pickedDoc);                    await lyricManager.uploadLocalLyric(musicItem, lyricContent);
                    Toast.success(t("toast.settingSuccess"));
                    hidePanel();
                } catch (e: any) {
                    errorLog("歌词操作失败", e);
                    Toast.warn(t("panel.musicItemLyricOptions.settingFail", {
                        reason: e?.message,
                    }));
                }
            },
        },
        {
            icon: "arrow-up-tray",
            title: t("panel.musicItemLyricOptions.uploadLocalLyricTranslation"),
            async onPress() {
                try {
                    const result = await getDocumentAsync({
                        copyToCacheDirectory: true,
                    });
                    if (result.canceled) {
                        return;
                    }
                    const pickedDoc = result.assets?.[0]?.uri;
                    if (!pickedDoc) {
                        return;
                    }
                    const lyricContent = await readAsStringAsync(pickedDoc);                    await lyricManager.uploadLocalLyric(musicItem, lyricContent, "translation");
                    Toast.success(t("toast.settingSuccess"));
                    hidePanel();
                } catch (e: any) {
                    errorLog("歌词操作失败", e);
                    Toast.warn(t("panel.musicItemLyricOptions.settingFail", {
                        reason: e?.message,
                    }));
                }
            },
        },
        {
            icon: "pencil-square",
            title: t("panel.musicItemLyricOptions.editLyric"),
            onPress() {
                hidePanel();
                navigate(ROUTE_PATH.LYRIC_EDITOR, { musicItem: musicItem as any });
            },
        },
        {
            icon: "trash-outline",
            title: t("panel.musicItemLyricOptions.deleteLocalLyric"),
            async onPress() {
                try {
                    lyricManager.removeLocalLyric(musicItem);
                    hidePanel();
                } catch (e: any) {
                    errorLog("歌词操作失败", e);
                    Toast.warn(t("panel.musicItemLyricOptions.deleteFail", {
                        reason: e?.message,
                    }));
                }
            },
        },
    ];

    return (
        <PanelBase
            renderBody={() => (
                <>
                    <View style={style.header}>
                        <FastImage
                            style={style.artwork}
                            source={musicItem?.artwork}
                            placeholderSource={ImgAsset.albumDefault}
                        />
                        <View style={style.content}>
                            <ThemeText numberOfLines={2} style={style.title}>
                                {musicItem?.title}
                            </ThemeText>
                            <ThemeText
                                fontColor="textSecondary"
                                fontSize="description"
                                numberOfLines={2}>
                                {musicItem?.artist}{" "}
                                {musicItem?.album ? `- ${musicItem.album}` : ""}
                            </ThemeText>
                        </View>
                    </View>
                    <Divider />
                    <View style={style.wrapper}>
                        <FlatList
                            data={options}
                            getItemLayout={(_, index) => ({
                                length: ITEM_HEIGHT,
                                offset: ITEM_HEIGHT * index,
                                index,
                            })}
                            ListFooterComponent={<View style={style.footer} />}
                            style={[
                                style.listWrapper,
                                {
                                    marginBottom: safeAreaInsets.bottom,
                                },
                            ]}
                            keyExtractor={_ => _.title}
                            renderItem={({ item }) =>
                                item.show !== false ? (
                                    <ListItem
                                        withHorizontalPadding
                                        heightType="small"
                                        onPress={item.onPress}>
                                        <ListItem.ListItemIcon
                                            width={rpx(48)}
                                            icon={item.icon}
                                            iconSize={iconSizeConst.light}
                                        />
                                        <ListItem.Content title={item.title} />
                                    </ListItem>
                                ) : null
                            }
                        />
                    </View>
                </>
            )}
        />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: rpx(750),
        flex: 1,
    },
    header: {
        width: rpx(750),
        height: rpx(200),
        flexDirection: "row",
        padding: rpx(24),
    },
    listWrapper: {
        paddingTop: rpx(12),
    },
    artwork: {
        width: rpx(140),
        height: rpx(140),
        borderRadius: rpx(16),
    },
    content: {
        marginLeft: rpx(36),
        width: rpx(526),
        height: rpx(140),
        justifyContent: "space-around",
    },
    title: {
        paddingRight: rpx(24),
    },
    footer: {
        width: rpx(750),
        height: rpx(30),
    },
    }),
);
