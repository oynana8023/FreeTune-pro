import MusicSheetPage from "@ft/components/musicSheetPage";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import React from "react";

import useAlbumDetail from "./hooks/useAlbumMusicList";

export default function AlbumDetail() {
    const { albumItem: originalAlbumItem } = useParams<"album-detail">();
    const [requestStateCode, albumItem, musicList, getAlbumDetail] =
        useAlbumDetail(originalAlbumItem);
    const { t } = useI18N();

    return (
        <MusicSheetPage
            navTitle={albumItem?.title || t("common.sheet")}
            sheetInfo={albumItem}
            state={requestStateCode}
            onRetry={getAlbumDetail}
            onLoadMore={getAlbumDetail}
            musicList={musicList}
        />
    );
}
