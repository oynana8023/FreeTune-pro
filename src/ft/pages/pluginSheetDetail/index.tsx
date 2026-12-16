import MusicSheetPage from "@ft/components/musicSheetPage";
import i18n from "@ft/i18n";
import { useParams } from "@ft/router";
import React from "react";

import usePluginSheetMusicList from "./hooks/usePluginSheetMusicList";


export default function PluginSheetDetail() {
    const { sheetInfo } = useParams<"plugin-sheet-detail">();

    const [requestState, sheetItem, musicList, getSheetDetail, loadFullList] =
        usePluginSheetMusicList(sheetInfo as IMusic.IMusicSheetItem);
    return (
        <MusicSheetPage
            canStar
            sheetInfo={sheetItem}
            navTitle={sheetInfo?.title ?? i18n.t("common.sheet")}
            musicList={musicList}
            state={requestState}
            onRetry={getSheetDetail}
            onLoadMore={getSheetDetail}
            loadFullList={loadFullList}
        />
    );
}
