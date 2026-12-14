import { RequestStateCode } from "@ft/tokens/commonConst";
import { useEffect, useRef, useState } from "react";

import PluginManager from "@/compat/pluginManager";
import { sessionLog } from "@/core/sessionLog";

export default function useTopListDetail(
    topListItem: IMusic.IMusicSheetItemBase | null,
    pluginHash: string,
) {
    const [mergedTopListItem, setMergedTopListItem] =
        useState<ICommon.WithMusicList<IMusic.IMusicSheetItemBase> | null>(
            topListItem,
        );

    const pageRef = useRef(1);
    /** 并发闸：空结果/报错后页面会重试，没有这道闸同一次失败会被连打十几次（日志里刷成一片） */
    const busyRef = useRef(false);

    const [requestState, setRequestState] = useState(RequestStateCode.IDLE);

    async function loadMore() {
        if (!topListItem) {
            return;
        }
        if (busyRef.current) {
            return;
        }
        busyRef.current = true;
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
            const list = result.musicList ?? [];
            // 「共 100 首」却一首都没取到：这是插件/路由的错，不是「榜单本来就空」。
            // 真机上出现过这种假空态，用户只能读到「什么都没有呀~」，看不出该怪谁。
            // 所以不进 FINISHED（那会变成「确实没有」的空态），进 ERROR 让页面给重试，
            // 同时把榜单 rawId 与插件名记进会话日志，下一次能从日志直接定位是哪张卡。
            if (
                currentPage === 1 &&
                list.length === 0 &&
                ((result.topListItem?.worksNum ?? topListItem.worksNum ?? 0) > 0)
            ) {
                sessionLog.record(
                    'error',
                    `榜单详情空列表：${topListItem.title ?? ''} · rawId=${String(topListItem.id ?? '')} · 插件=${plugin?.name ?? pluginHash} · 声明 ${String(result.topListItem?.worksNum ?? topListItem.worksNum)} 首`,
                );
                setMergedTopListItem(
                    prev =>
                        ({
                            ...prev,
                            ...result.topListItem,
                            musicList: [],
                        } as IMusic.IMusicSheetItem),
                );
                setRequestState(RequestStateCode.ERROR);
                return;
            }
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
        } finally {
            busyRef.current = false;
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
