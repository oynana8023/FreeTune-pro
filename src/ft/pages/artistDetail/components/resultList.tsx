import ListEmpty from "@ft/base/listEmpty";
import ListFooter from "@ft/base/listFooter";
import { useParams } from "@ft/router";
import { RequestStateCode } from "@ft/tokens/commonConst";
import rpx from "@ft/utils/rpx";
import { FlashList } from "@shopify/flash-list";
import { useAtom } from "jotai";
import React, { useEffect, useRef, useState } from "react";

import useQueryArtist from "../hooks/useQuery";
import { IQueryResult, scrollToTopAtom } from "../store/atoms";

const ITEM_HEIGHT = rpx(120);

interface IResultListProps<
    T extends IArtist.ArtistMediaType = IArtist.ArtistMediaType,
> {
    tab: T;
    data: IQueryResult<T>;
    renderItem: (info: {
        item: ICommon.SupportMediaItemBase[IArtist.ArtistMediaType];
        index: number;
    }) => React.ReactElement;
}
export default function ResultList(props: IResultListProps) {
    const { data, renderItem, tab } = props;
    const [scrollToTopState, setScrollToTopState] = useAtom(scrollToTopAtom);
    const lastScrollY = useRef<number>(0);
    const { pluginHash, artistItem } = useParams<"artist-detail">();
    const [queryState, setQueryState] = useState<RequestStateCode>(
        data?.state ?? RequestStateCode.IDLE,
    );

    const queryArtist = useQueryArtist(pluginHash);

    useEffect(() => {
        queryState === RequestStateCode.IDLE && queryArtist(artistItem, 1, tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    useEffect(() => {
        setQueryState(data?.state ?? RequestStateCode.IDLE);
    }, [data]);

    return (
        <FlashList
                drawDistance={800}
            onScroll={e => {
                const currentY = e.nativeEvent.contentOffset.y;
                if (
                    !scrollToTopState &&
                    currentY < ITEM_HEIGHT * 8 - rpx(350)
                ) {
                    currentY < lastScrollY.current && setScrollToTopState(true);
                } else {
                    if (scrollToTopState && currentY > ITEM_HEIGHT * 8) {
                        currentY > lastScrollY.current &&
                            setScrollToTopState(false);
                    }
                }
                lastScrollY.current = currentY;
            }}
            ListEmptyComponent={<ListEmpty state={queryState} onRetry={() => {
                queryArtist(artistItem, 1, tab);
            }}/>}
            ListFooterComponent={
                data.data?.length ? <ListFooter state={queryState} onRetry={() => {
                    queryArtist(artistItem, undefined, tab);
                }}/> : null
            }
            onEndReached={() => {
                (queryState === RequestStateCode.IDLE ||
                    queryState === RequestStateCode.PARTLY_DONE) &&
                    queryArtist(artistItem, undefined, tab);
            }}
            overScrollMode="always" 
            data={data.data ?? []}
            renderItem={renderItem}
        />
    );
}
