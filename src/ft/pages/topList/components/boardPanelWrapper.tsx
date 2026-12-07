import { useAtomValue } from "jotai";
import React, { useCallback, useEffect, useState } from "react";

import useGetTopList from "../hooks/useGetTopList";
import { pluginsTopListAtom } from "../store/atoms";

import BoardPanel from "./boardPanel";

interface IBoardPanelProps {
    hash: string;
}
export default function BoardPanelWrapper(props: IBoardPanelProps) {
    const { hash } = props ?? {};
    const topLists = useAtomValue(pluginsTopListAtom);
    const getTopList = useGetTopList();
    const topListData = topLists[hash];
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        getTopList(hash);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await getTopList(hash, true);
        } finally {
            setRefreshing(false);
        }
    }, [getTopList, hash]);

    if (!topListData) {
        return null;
    }

    return (
        <BoardPanel
            topListData={topListData}
            hash={hash}
            refreshing={refreshing}
            onRefresh={onRefresh}
        />
    );
}
