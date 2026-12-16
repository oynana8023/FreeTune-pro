import { RequestStateCode } from "@ft/tokens/commonConst";
import { useCallback, useEffect, useRef, useState } from "react";

import PluginManager from "@/compat/pluginManager";

export default function usePluginSheetMusicList(
    originalSheetItem: IMusic.IMusicSheetItem | null,
) {
    const currentPageRef = useRef(1);

    const [requestState, setRequestState] = useState<RequestStateCode>(RequestStateCode.IDLE);
    const [sheetItem, setSheetItem] = useState<IMusic.IMusicSheetItem | null>(
        originalSheetItem,
    );
    const [musicList, setMusicList] = useState<IMusic.IMusicItem[]>(
        originalSheetItem?.musicList ?? [],
    );
    // 播放全部/点歌时要「整张歌单」，不能只用已经翻出来的那几页
    const musicListRef = useRef<IMusic.IMusicItem[]>(musicList);
    musicListRef.current = musicList;

    const getSheetDetail = useCallback(
        async function () {
            // 加载中：直接退出
            if (originalSheetItem === null ||
                requestState === RequestStateCode.FINISHED ||
                requestState === RequestStateCode.PENDING_FIRST_PAGE ||
                requestState === RequestStateCode.PENDING_REST_PAGE) {
                return;
            }
            try {
                if (currentPageRef.current === 1) {
                    setRequestState(RequestStateCode.PENDING_FIRST_PAGE);
                } else {
                    setRequestState(RequestStateCode.PENDING_REST_PAGE);
                }
                const plugin = PluginManager.getByMedia(
                    originalSheetItem as any,
                );
                // 旧协议 getMusicSheetInfo / 上游 getPlaylistInfo
                const result = plugin
                    ? await PluginManager.callPluginMethod<any>(
                          plugin,
                          ["getMusicSheetInfo", "getPlaylistInfo"],
                          [originalSheetItem, currentPageRef.current],
                          null,
                      )
                    : null;
                if (!result) {
                    throw new Error();
                }
                if (result?.sheetItem) {
                    setSheetItem(prev => ({
                        ...(prev ?? {}),
                        ...(result.sheetItem as IMusic.IMusicSheetItem),
                        platform: originalSheetItem.platform,
                    }));
                }
                if (result?.musicList) {
                    setMusicList(prev => {
                        if (currentPageRef.current === 1) {
                            return result?.musicList ?? prev;
                        } else {
                            return [...prev, ...(result.musicList ?? [])];
                        }
                    });
                }
                if (result.isEnd) {
                    setRequestState(RequestStateCode.FINISHED);
                } else {
                    setRequestState(RequestStateCode.PARTLY_DONE);
                }
                currentPageRef.current += 1;
            } catch {
                setRequestState(RequestStateCode.ERROR);
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
        [requestState],
    );

    /**
     * 把歌单剩余页全部拉完。
     *
     * 歌单详情是分页加载的（插件每页十几到二十首），「播放全部」如果只用当前
     * 内存里的这几十首，队列就永远只有这么长——用户看到的「176 首歌单、播放列表
     * 只有 20 首」就是这么来的。这里直接把剩余页拉完再交给播放器。
     *
     * 最多拉 40 页兜底，防止插件 isEnd 恒 false 时死循环。
     */
    const loadFullList = useCallback(async (): Promise<IMusic.IMusicItem[]> => {
        if (originalSheetItem === null) {
            return musicListRef.current;
        }
        const plugin = PluginManager.getByMedia(originalSheetItem as any);
        if (!plugin) {
            return musicListRef.current;
        }
        let all = [...musicListRef.current];
        let page = currentPageRef.current;
        let guard = 0;
        let ended = false;
        while (guard < 40) {
            guard += 1;
            try {
                const result = await PluginManager.callPluginMethod<any>(
                    plugin,
                    ["getMusicSheetInfo", "getPlaylistInfo"],
                    [originalSheetItem, page],
                    null,
                );
                if (!result) break;
                if (Array.isArray(result.musicList) && result.musicList.length) {
                    all = [...all, ...result.musicList];
                }
                page += 1;
                if (result.isEnd) {
                    ended = true;
                    break;
                }
            } catch {
                break;
            }
        }
        musicListRef.current = all;
        setMusicList(all);
        currentPageRef.current = page;
        if (ended) {
            setRequestState(RequestStateCode.FINISHED);
        } else if (all.length > 0) {
            setRequestState(RequestStateCode.PARTLY_DONE);
        }
        return all;
    }, [originalSheetItem]);

    useEffect(() => {
        getSheetDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    return [
        requestState,
        sheetItem,
        musicList,
        getSheetDetail,
        loadFullList,
    ] as const;
}
