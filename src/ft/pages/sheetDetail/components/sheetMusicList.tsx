import CommonSheetMusicList from "@ft/components/musicSheetPage/components/sheetMusicList";
import { useParams } from "@ft/router";
import { RequestStateCode } from "@ft/tokens/commonConst";
import React from "react";


import { useSheetItem } from "@/compat/musicSheet";
import { useCurrentMusic } from "@/compat/trackPlayer";

/**
 * 本地歌单详情列表
 *
 * 复用通用歌单页的列表主体：手机单栏 + 折叠/平板双栏的响应式逻辑只维护一份。
 * 本地歌单数据常驻内存，没有网络请求状态，固定传 IDLE。
 */
export default function SheetMusicList() {
    const { id = "favorite" } = useParams<"local-sheet-detail">();
    const sheet = useSheetItem(id);
    const currentMusic = useCurrentMusic();

    return (
        <CommonSheetMusicList
            sheetInfo={sheet as IMusic.IMusicSheetItem | null}
            musicList={sheet?.musicList ?? null}
            state={RequestStateCode.IDLE}
            highlightMusicItem={currentMusic}
        />
    );
}
