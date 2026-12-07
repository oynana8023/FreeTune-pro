import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import Input from "@ft/base/input";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useDeferredValue, useMemo, useState } from "react";
import { StyleSheet } from "react-native";

import SearchResult from "./searchResult";

function filterMusic(query: string, musicList: IMusic.IMusicItem[]) {
    if (query?.length === 0) {
        return musicList;
    }
    return musicList.filter(_ =>
        `${_.title} ${_.artist} ${_.album} ${_.platform}`
            .toLowerCase()
            .includes(query.toLowerCase()),
    );
}

export default function SearchMusicList() {
    const { musicList, musicSheet } = useParams<"search-music-list">();
    const [query, setQuery] = useState("");

    const palette = useConceptPalette();
    const { t } = useI18N();

    // 用 deferred value 让输入保持流畅，过滤大歌单时不阻塞打字
    const deferredQuery = useDeferredValue(query);
    const result = useMemo(
        () => filterMusic(deferredQuery.trim(), musicList ?? []),
        [deferredQuery, musicList],
    );

    const onChangeSearch = (_: string) => {
        setQuery(_);
    };

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar backgroundColor="transparent" />
            <AppBar backgroundColor="transparent" color={palette.text}>
                <Input
                    style={style.searchBar}
                    fontColor={palette.text}
                    placeholder={t("searchMusicList.searchPlaceHolder")}
                    accessible
                    autoFocus
                    accessibilityLabel="搜索框"
                    accessibilityHint={t("searchMusicList.searchLabel.a11y")}
                    value={query}
                    onChangeText={onChangeSearch}
                />
            </AppBar>
            <SearchResult result={result} musicSheet={musicSheet} />
            <MusicBar />
        </VerticalSafeAreaView>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    searchBar: {
        minWidth: rpx(375),
        flex: 1,
        borderRadius: rpx(64),
        height: rpx(64),
        fontSize: rpx(32),
    },
    }),
);
