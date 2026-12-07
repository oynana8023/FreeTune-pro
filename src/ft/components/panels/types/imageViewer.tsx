import { Button } from "@ft/base/button";
import PanelFullscreen from "@ft/components/panels/base/panelFullscreen";
import useOrientation from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { saveToGallery } from "@ft/utils/fileUtils";
import { errorLog } from "@ft/utils/log";
import rpx, { vh, vw , responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React from "react";
import { Image, StyleSheet } from "react-native";

interface IImageViewerProps {
    // 图片路径
    url: string;
}

export default function ImageViewer(props: IImageViewerProps) {
    const { url } = props;
    const orientation = useOrientation();
    const { t } = useI18N();

    return (
        <PanelFullscreen
            hasMask
            animationType="Scale"
            containerStyle={styles.container}>
            <Image
                style={orientation === "vertical" ? styles.imgVertical : styles.imgHorizontal}
                source={{
                    uri: url,
                }}
            />
            <Button
                text={t("panel.imageViewer.saveImage")}
                type="primary"
                style={styles.button}
                onPress={() => {
                    saveToGallery(url)
                        .then((resultPath) => {
                            Toast.success(t("panel.imageViewer.saveImageSuccess", {
                                path: resultPath,
                            }));
                        }).catch(e => {
                            errorLog("Save failed", e?.message ?? e);
                            Toast.warn(t("panel.imageViewer.saveImageFail", {
                                reason: e?.message ?? e,
                            }));
                        });
                }}
            />
        </PanelFullscreen>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    // 两种朝向各一套尺寸：都由 vw/vh 换算，交给 responsiveStyles 在短边跨阈值时重建
    imgVertical: {
        width: vw(100),
        minHeight: vw(100),
        maxHeight: vh(100),
        resizeMode: "cover",
    },
    imgHorizontal: {
        maxWidth: vw(80),
        height: vh(60),
        minWidth: vh(60),
        resizeMode: "cover",
    },
    container: {
        justifyContent: "center",
        alignItems: "center",
        gap: rpx(48),
    },
    button: {
        marginHorizontal: rpx(24),
        paddingHorizontal: rpx(200),
    },
    }),
);
