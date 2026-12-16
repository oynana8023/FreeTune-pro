import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import useOrientation from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate, useParams } from "@ft/router";
import globalStyle from "@ft/tokens/globalStyle";
import { useAtom, useSetAtom } from "jotai";
import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";

import Body from "./components/body";
import Header from "./components/header";
import { initQueryResult, queryResultAtom, scrollToTopAtom } from "./store/atoms";


export default function ArtistDetail() {
    const [queryResult, setQueryResult] = useAtom(queryResultAtom);
    const { artistItem } = useParams<"artist-detail">();
    const setScrollToTopState = useSetAtom(scrollToTopAtom);
    const navigate = useNavigate();
    const orientation = useOrientation();
    const { t } = useI18N();

    useEffect(() => {
        return () => {
            setQueryResult(initQueryResult);
            setScrollToTopState(true);
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 引用恒定（setter/动画值），写进依赖只会多渲染
    }, []);

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <AppBar
                withStatusBar
                menu={[
                    {
                        title: t("artistDetail.menu.batchEditMusic"),
                        icon: "pencil-square",
                        onPress() {
                            navigate(ROUTE_PATH.MUSIC_LIST_EDITOR, {
                                musicList: (queryResult?.music?.data ?? []) as IMusic.IMusicItem[],
                                musicSheet: {
                                    title: t("artistDetail.musicSheet", {
                                        artist: artistItem.name,
                                    }),
                                },
                            });
                        },
                    },
                ]}>
                {t("common.artist")}
            </AppBar>
            <View
                style={
                    orientation === "horizontal"
                        ? style.horizontal
                        : globalStyle.flex1
                }>
                <Header neverFold={orientation === "horizontal"} />
                <Body />
            </View>

            <MusicBar />
        </VerticalSafeAreaView>
    );
}

const style = StyleSheet.create({
    horizontal: {
        flexDirection: "row",
        flex: 1,
    },
});
