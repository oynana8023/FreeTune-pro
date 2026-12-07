import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import MusicList from "@ft/components/musicList";
import musicHistory, { useMusicHistory } from "@ft/core/musicHistory";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { musicHistorySheetId, RequestStateCode } from "@ft/tokens/commonConst";
import globalStyle from "@ft/tokens/globalStyle";
import React from "react";

export default function History() {
    const musicHistoryList = useMusicHistory();

    const navigate = useNavigate();
    const { t } = useI18N();

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar
                menu={[
                    {
                        icon: "trash-outline",
                        title: t("history.clearHistory"),
                        onPress() {
                            if (musicHistoryList.length) {
                                musicHistory.clearMusic();
                            }
                        },
                    },
                    {
                        icon: "pencil-square",
                        title: t("common.edit"),
                        onPress() {
                            navigate(ROUTE_PATH.MUSIC_LIST_EDITOR, {
                                musicList: musicHistoryList,
                                musicSheet: {
                                    id: musicHistorySheetId,
                                    title: t("history.title"),
                                },
                            });
                        },
                    },
                ]}>
                {t("history.title")}
            </AppBar>
            <MusicList
                musicList={musicHistoryList}
                showIndex
                state={RequestStateCode.IDLE}
                musicSheet={{
                    id: musicHistorySheetId,
                    title: t("history.title"),
                    musicList: musicHistoryList,
                } as IMusic.IMusicSheetItem}
            />
            <MusicBar />
        </VerticalSafeAreaView>
    );
}
