import { RequestStateCode } from "@ft/tokens/commonConst";
import { useEffect, useRef, useState } from "react";

import PluginManager from "@/compat/pluginManager";

export default function useTopListDetail(
    topListItem: IMusic.IMusicSheetItemBase | null,
    pluginHash: string,
) {
    const [mergedTopListItem, setMergedTopListItem] =
        useState<ICommon.WithMusicList<IMusic.IMusicSheetItemBase> | null>(
            topListItem,
        );

    const pageRef = useRef(1);

    const [requestState, setRequestState] = useState(RequestStateCode.IDLE);

    async function loadMore() {
        if (!topListItem) {
            return;
        }
        try {
            if (
                requestState === RequestStateCode.PENDING_FIRST_PAGE ||
                requestState === RequestStateCode.PENDING_REST_PAGE ||
                requestState === RequestStateCode.FINISHED
            ) {
                return;
            }
            if (pageRef.current === 1) {
                setRequestState(RequestStateCode.PENDING_FIRST_PAGE);
            } else {
                setRequestState(RequestStateCode.PENDING_REST_PAGE);
            }
            // hash 拿不到（旧链路/缓存数据）时退回按 platform 反查插件，避免整页直接报错
            const plugin =
                (pluginHash
                    ? PluginManager.getByHash(pluginHash)
                    : undefined) ??
                PluginManager.getByMedia(topListItem);
            const result = await plugin?.methods?.getTopListDetail(
                topListItem,
                pageRef.current,
            );
            if (!result) {
                throw new Error();
            }
            const currentPage = pageRef.current;
            setMergedTopListItem(
                prev =>
                    ({
                        ...prev,
                        ...result.topListItem,
                        musicList:
                            currentPage === 1
                                ? result.musicList ?? []
                                : [
                                    ...(prev?.musicList ?? []),
                                    ...(result.musicList ?? []),
                                ],
                    } as IMusic.IMusicSheetItem),
            );

            if (result.isEnd === false) {
                setRequestState(RequestStateCode.PARTLY_DONE);
            } else {
                setRequestState(RequestStateCode.FINISHED);
            }
            pageRef.current++;
        } catch {
            setRequestState(RequestStateCode.ERROR);
        }
    }

    useEffect(() => {
        if (topListItem === null) {
            return;
        }
        loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);
    return [mergedTopListItem, requestState, loadMore] as const;
}
