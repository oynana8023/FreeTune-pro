/**
 * 本地合集详情（文件夹 / 专辑 / 歌手 三类共用一个页面）
 *
 * 集合的分组口径与列表页完全一致：都走 `groupLocalMusic`，详情页只是按 key 把那一组取出来，
 * 这样「列表上显示 12 首」与「点进去看到 12 首」不会因为两套判断而错位。
 */
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import HorizontalSafeAreaView from "@ft/base/horizontalSafeAreaView";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import MusicList from "@ft/components/musicList";
import { useLocalLibraryList } from "@ft/core/librarySync";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import {
    localMusicSheetId,
    localPluginPlatform,
    RequestStateCode,
} from "@ft/tokens/commonConst";
import globalStyle from "@ft/tokens/globalStyle";
import React, { useMemo } from "react";

import { groupLocalMusic } from "../localMusic/mainPage/collections";


export default function LocalCollectionDetail() {
    const { view, key, title } = useParams<"local-collection-detail">();
    const { t } = useI18N();
    const musicList = useLocalLibraryList();

    const collection = useMemo(() => {
        const groups = groupLocalMusic(musicList, view, {
            unknownAlbum: t("common.unknownAlbum"),
            unknownArtist: t("common.unknownArtist"),
            rootFolder: t("localMusic.rootFolder"),
        });
        return groups.find(group => group.key === key);
    }, [musicList, view, key, t]);

    const songs = collection?.items ?? [];

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{title ?? t("common.local")}</AppBar>
            <HorizontalSafeAreaView style={globalStyle.flex1}>
                <MusicList
                    musicList={songs}
                    showIndex
                    state={RequestStateCode.FINISHED}
                    musicSheet={{
                        id: `${localMusicSheetId}:${view}:${key}`,
                        title: title ?? t("common.local"),
                        platform: localPluginPlatform,
                        musicList: songs,
                    }}
                />
            </HorizontalSafeAreaView>
            <MusicBar />
        </VerticalSafeAreaView>
    );
}
