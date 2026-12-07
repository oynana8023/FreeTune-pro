import Image from "@ft/base/image";
import Input from "@ft/base/input";
import ThemeText from "@ft/base/themeText";
import useColors from "@ft/hooks/useColors";
import i18n, { useI18N } from "@ft/i18n";
import { ImgAsset } from "@ft/tokens/assetsConst";
import pathConst from "@ft/tokens/pathConst";
import { fontSizeConst } from "@ft/tokens/uiConst";
import { copyAsync, deleteAsync, getInfoAsync } from "@ft/utils/fileSystemShim";
import { addFileScheme, addRandomHash } from "@ft/utils/fileUtils";
import { launchImageLibrary } from "@ft/utils/imagePicker";
import { errorLog } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React, { useMemo, useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";

import MusicSheet from "@/compat/musicSheet";

import { hideDialog } from "../useDialog";

import Dialog from "./base";


interface IEditSheetDetailProps {
    musicSheet: IMusic.IMusicSheetItem;
}
export default function EditSheetDetailDialog(props: IEditSheetDetailProps) {
    const { musicSheet } = props;
    const colors = useColors();
    // 尺寸/边框宽度是静态的，进 StyleSheet；只有下划线颜色随主题色板变
    const titleInputColor = useMemo(() => ({ borderBottomColor: colors.text }), [colors.text]);

    const [coverImg, setCoverImg] = useState(musicSheet?.coverImg);
    const [title, setTitle] = useState(musicSheet?.title);

    const { t } = useI18N();

    // onCover

    const onChangeCoverPress = async () => {
        try {
            const result = await launchImageLibrary({
                mediaType: "photo",
            });
            const uri = result.assets?.[0]?.uri;
            if (!uri) {
                return;
            }
            setCoverImg(uri);
        } catch (e) {
            errorLog("歌单详情操作失败", e);
        }
    };

    function onTitleChange(_: string) {
        setTitle(_);
    }

    async function onConfirm() {
        // 判断是否相同
        if (coverImg === musicSheet?.coverImg && title === musicSheet?.title) {
            hideDialog();
            return;
        }

        let newCoverImg = coverImg;
        if (coverImg && coverImg !== musicSheet?.coverImg) {
            newCoverImg = addFileScheme(
                `${pathConst.dataPath}sheet${musicSheet.id}${coverImg.substring(
                    coverImg.lastIndexOf("."),
                )}`,
            );
            try {
                if ((await getInfoAsync(newCoverImg)).exists) {
                    await deleteAsync(newCoverImg, {
                        idempotent: true, // 报错时不抛异常
                    });
                }
                await copyAsync({
                    from: coverImg,
                    to: newCoverImg,
                });
            } catch (e) {
                errorLog("歌单详情操作失败", e);
            }
        }
        let _title = title;
        if (!_title?.length) {
            _title = musicSheet.title;
        }
        // 更新歌单信息
        MusicSheet.updateMusicSheetBase(musicSheet.id, {
            coverImg: newCoverImg ? addRandomHash(newCoverImg) : undefined,
            title: _title,
        }).then(() => {
            Toast.success(i18n.t("toast.updateSheetSuccess"));
        });
        hideDialog();
    }

    return (
        <Dialog onDismiss={hideDialog}>
            <Dialog.Content>
                <View style={style.row}>
                    <ThemeText>{t("common.cover")}</ThemeText>
                    <TouchableOpacity
                        onPress={onChangeCoverPress}
                        onLongPress={() => {
                            setCoverImg(undefined);
                        }}>
                        <Image
                            style={style.coverImg}
                            uri={coverImg}
                            emptySrc={ImgAsset.albumDefault}
                        />
                    </TouchableOpacity>
                </View>
                <View style={style.row}>
                    <ThemeText>{t("dialog.editSheetDetail.sheetName")}</ThemeText>
                    <Input
                        numberOfLines={1}
                        textAlign="right"
                        value={title}
                        hasHorizontalPadding={false}
                        onChangeText={onTitleChange}
                        style={[style.titleInput, titleInputColor]}
                    />
                </View>
            </Dialog.Content>
            <Dialog.Actions
                actions={[
                    {
                        title: t("common.cancel"),
                        type: "normal",
                        onPress: hideDialog,
                    },
                    {
                        title: t("common.confirm"),
                        type: "primary",
                        onPress: onConfirm,
                    },
                ]}
            />
        </Dialog>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    row: {
        marginTop: rpx(28),
        height: rpx(120),
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingBottom: rpx(12),
    },
    titleInput: {
        height: fontSizeConst.content * 2.5,
        width: "50%",
        borderBottomWidth: 1,
        includeFontPadding: false,
    },
    coverImg: {
        width: rpx(100),
        height: rpx(100),
        borderRadius: rpx(28),
    },
    }),
);
