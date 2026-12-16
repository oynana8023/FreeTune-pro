import Icon, { IIconName } from "@ft/base/icon";
import ThemeText from "@ft/base/themeText";
import { showPanel } from "@ft/components/panels/usePanel";
import useOrientation from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { iconSizeConst } from "@ft/tokens/uiConst";
import { produce } from "@ft/utils/immutable";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import { useAtom, useSetAtom } from "jotai";
import React, { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import TrackPlayer from "@/compat/trackPlayer";
import { download } from "@/core/download";

import { editingMusicListAtom, musicListChangedAtom } from "../store/atom";

export default function Bottom() {
    const { musicSheet } = useParams<"music-list-editor">();
    const [editingMusicList, setEditingMusicList] =
        useAtom(editingMusicListAtom);
    const setMusicListChanged = useSetAtom(musicListChangedAtom);
    const { t } = useI18N();
    const orientation = useOrientation();
    const landscape = orientation === "horizontal";

    const selectedEditorItems = useMemo(
        () => editingMusicList.filter(_ => _.checked),
        [editingMusicList],
    );

    const selectedItems = useMemo(
        () => selectedEditorItems.map(_ => _.musicItem),
        [selectedEditorItems],
    );

    function resetSelectedIndices() {
        setEditingMusicList(
            editingMusicList.map(_ => ({
                musicItem: _.musicItem,
                checked: false,
            })),
        );
    }

    return (
        <View style={landscape ? style.wrapperLandscape : style.wrapper}>
            <BottomIcon
                icon="motion-play"
                title={t("musicListEditor.addToNextPlay")}
                onPress={async () => {
                    TrackPlayer.addNext(selectedItems);
                    resetSelectedIndices();
                    Toast.success(t("toast.addToNextPlay"));
                }}
            />
            <BottomIcon
                icon="folder-plus"
                title={t("musicListEditor.addToSheet")}
                onPress={() => {
                    if (selectedItems.length) {
                        showPanel("AddToMusicSheet", {
                            musicItem: selectedItems,
                        });
                        resetSelectedIndices();
                    }
                }}
            />
            <BottomIcon
                icon="arrow-down-tray"
                title={t("common.download")}
                onPress={() => {
                    if (selectedItems.length) {
                        download.enqueue(selectedItems);
                        Toast.success(
                            t("toast.beginDownload"),
                        );
                        resetSelectedIndices();
                    }
                }}
            />
            <BottomIcon
                icon="trash-outline"
                title={t("common.delete")}
                color={
                    selectedItems.length && musicSheet?.id
                        ? "text"
                        : "textSecondary"
                }
                onPress={() => {
                    if (selectedItems.length && musicSheet?.id) {
                        setEditingMusicList(
                            produce(prev => prev.filter(_ => !_.checked)),
                        );
                        setMusicListChanged(true);
                        Toast.warn(t("toast.rememberToSave"));
                    }
                }}
            />
        </View>
    );
}

interface IBottomIconProps {
    icon: IIconName;
    title: string;
    color?: "text" | "textSecondary";
    onPress: () => void;
}
function BottomIcon(props: IBottomIconProps) {
    const { icon, title, onPress, color = "text" } = props;
    const palette = useConceptPalette();
    return (
        <Pressable hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={onPress}
            style={[style.bottomIconWrapper, { backgroundColor: palette.accent }]}>
            {/* 只让外层 Pressable 接点击：Icon 自己也带 onPress 会变成一次点击触发两次 */}
            <Icon
                name={icon}
                color={palette.onAccent}
                style={color === "textSecondary" ? style.opacity_06 : undefined}
                size={iconSizeConst.big}
            />
            <ThemeText
                fontSize="subTitle"
                color={palette.onAccent}
                opacity={color === "textSecondary" ? 0.6 : undefined}
                style={style.bottomIconText}>
                {title}
            </ThemeText>
        </Pressable>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        height: rpx(144),
        flexDirection: "row",
    },

    wrapperLandscape: {
        width: rpx(190),
        height: "100%",
        flexDirection: "column",
    },
    bottomIconWrapper: {
        flex: 1,
        height: "100%",
        alignItems: "center",
        justifyContent: "center",
    },
    bottomIconText: {
        marginTop: rpx(12),
    },
    opacity_06: {
        opacity: 0.6,
    },
    }),
);
