import ConceptBackground from "@ft/base/conceptBackground";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import { RequestStateCode } from "@ft/tokens/commonConst";
import globalStyle from "@ft/tokens/globalStyle";
import React from "react";

import NavBar from "./components/navBar";
import SheetMusicList from "./components/sheetMusicList";


interface IMusicSheetPageProps {
    navTitle: string;
    sheetInfo: ICommon.WithMusicList<IMusic.IMusicSheetItemBase> | null;
    musicList?: IMusic.IMusicItem[] | null;
    // 是否可收藏
    canStar?: boolean;
    // 状态
    state: RequestStateCode;
    onRetry?: () => void;
    onLoadMore?: () => void;
    /** 把歌单剩余页拉完，供「播放全部 / 点某首」时入队整张歌单 */
    loadFullList?: () => Promise<IMusic.IMusicItem[]>;
}

export default function MusicSheetPage(props: IMusicSheetPageProps) {
    const {
        navTitle,
        sheetInfo,
        musicList,
        canStar,
        onLoadMore,
        onRetry,
        state,
        loadFullList,
    } = props;

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <NavBar
                musicList={musicList ?? sheetInfo?.musicList ?? []}
                navTitle={navTitle}
            />
            <SheetMusicList
                canStar={canStar}
                sheetInfo={sheetInfo as any}
                musicList={musicList ?? sheetInfo?.musicList}
                state={state}
                onRetry={onRetry}
                onLoadMore={onLoadMore}
                loadFullList={loadFullList}
            />
            <MusicBar />
        </VerticalSafeAreaView>
    );
}
