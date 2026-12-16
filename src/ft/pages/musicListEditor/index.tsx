import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import useOrientation from "@ft/hooks/useOrientation";
import i18n from "@ft/i18n";
import { useParams } from "@ft/router";
import globalStyle from "@ft/tokens/globalStyle";
import { useSetAtom } from "jotai";
import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";

import Body from "./components/body";
import Bottom from "./components/bottom";
import { editingMusicListAtom, musicListChangedAtom } from "./store/atom";

export default function MusicListEditor() {
    const { musicSheet, musicList } = useParams<"music-list-editor">();

    const setEditingMusicList = useSetAtom(editingMusicListAtom);
    const setMusicListChanged = useSetAtom(musicListChangedAtom);
    const orientation = useOrientation();
    const landscape = orientation === "horizontal";

    useEffect(() => {
        setEditingMusicList(
            (musicList ?? []).map(_ => ({ musicItem: _, checked: false })),
        );
        return () => {
            setEditingMusicList([]);
            setMusicListChanged(false);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{musicSheet?.title ?? i18n.t("common.sheet")}</AppBar>
            {landscape ? (
                <View style={styles.landscapeRow}>
                    <Body />
                    <Bottom />
                </View>
            ) : (
                <>
                    <Body />
                    <Bottom />
                </>
            )}
        </VerticalSafeAreaView>
    );
}


const styles = StyleSheet.create({
    landscapeRow: { flex: 1, flexDirection: "row" },
});
