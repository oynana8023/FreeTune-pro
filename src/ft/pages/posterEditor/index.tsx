/**
 * 分享海报（全屏二级页）
 *
 * 之前是 bottom sheet：预览和图都被半屏截断，选项挤在底部，
 * 「选歌词 / 选写真」又盖在 sheet 之上，根本点不到。
 * 现在改成独立全屏页：预览按屏幕宽度铺开，选项整页可滚，
 * 选歌词、选写真走三级页（poster-lyric / poster-image），选完回填草稿再回本页。
 */
import AppBar from "@ft/base/appBar";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import globalStyle from "@ft/tokens/globalStyle";
import React from "react";
import { StyleSheet, View } from "react-native";

import { SharePosterBody } from "@ft/components/panels/types/sharePoster";

export default function PosterEditor() {
    const { musicItem, musicSheet, lyricLines } = useParams<"poster-editor">();
    const { t } = useI18N();

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <StatusBar />
            <AppBar>{t("sharePoster.title")}</AppBar>
            <View style={styles.body}>
                <SharePosterBody
                    musicItem={musicItem}
                    musicSheet={musicSheet}
                    lyricLines={lyricLines}
                />
            </View>
        </VerticalSafeAreaView>
    );
}

const styles = StyleSheet.create({
    body: { flex: 1 },
});
