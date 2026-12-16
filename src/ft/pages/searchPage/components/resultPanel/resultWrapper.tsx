import ListEmpty from "@ft/base/listEmpty";
import ListFooter from "@ft/base/listFooter";
import { SkeletonSongRow } from "@ft/base/skeleton";
import { useBreakpoint } from "@ft/hooks/useOrientation";
import useSearch from "@ft/pages/searchPage/hooks/useSearch";
import { ISearchResult, queryAtom } from "@ft/pages/searchPage/store/atoms";
import { RequestStateCode } from "@ft/tokens/commonConst";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { FlashList } from "@shopify/flash-list";
import { useAtomValue } from "jotai";
import React, { memo, useCallback, useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";


import { renderMap } from "./results";

interface IResultWrapperProps<
    T extends ICommon.SupportMediaType = ICommon.SupportMediaType,
> {
    tab: T;
    pluginHash: string;
    pluginName: string;
    searchResult: ISearchResult<T>;
    pluginSearchResultRef: React.MutableRefObject<ISearchResult<T>>;
}
function ResultWrapper<T extends ICommon.SupportMediaType = ICommon.SupportMediaType>(
    props: IResultWrapperProps<T>,
) {
    const { tab, pluginHash, searchResult, pluginSearchResultRef } = props;
    const search = useSearch();
    const [searchState, setSearchState] = useState<RequestStateCode>(
        searchResult?.state ?? RequestStateCode.IDLE,
    );
    const breakpoint = useBreakpoint();
    const query = useAtomValue(queryAtom);

    const ResultComponent = renderMap[tab]! as unknown as React.FC<{
        item: ISearchResult<T>["data"][number];
        index: number;
        pluginHash: string;
        pluginSearchResultRef: React.MutableRefObject<ISearchResult<T>>;
    }>;
    const data: ISearchResult<T>["data"] = searchResult?.data ?? [];

    const keyExtractor = useCallback(
        (item: ISearchResult<T>["data"][number], i: number) => `${i}-${item.platform}-${item.id}`,
        [],
    );

    useEffect(() => {
        if (searchState === RequestStateCode.IDLE) {
            search(query, 1, tab, pluginHash);
        }
        // 仅在挂载时触发首屏搜索；后续翻页/重试由 onRefresh / ListFooter 驱动，
        // 把 query 等放进依赖会导致每次输入都重复拉第一页
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        setSearchState(searchResult?.state ?? RequestStateCode.IDLE);
    }, [searchResult]);

    const renderItem = ({ item, index }: { item: ISearchResult<T>["data"][number]; index: number }) => (
        <ResultComponent
            item={item}
            index={index}
            pluginHash={pluginHash}
            pluginSearchResultRef={pluginSearchResultRef}
        />
    );

    // 首屏搜索：用与结果行同节奏的骨架占位，比居中转圈更能提示「这里会出一列内容」
    return searchState === RequestStateCode.PENDING_FIRST_PAGE ? (
        <View style={styles.skeletonWrap}>
            {[0, 1, 2, 3, 4, 5].map(i => (
                <SkeletonSongRow key={i} />
            ))}
        </View>
    ) : (
        <FlashList
                drawDistance={800}
            extraData={searchState}
            ListEmptyComponent={<ListEmpty state={searchState} onRetry={() => {
                search(query, 1, tab, pluginHash);
            }} />}
            ListFooterComponent={data?.length ? <ListFooter state={searchState} onRetry={() => {
                // 重试失败的“下一页”，而不是从头搜索：否则已加载的结果会被清空
                search(
                    query,
                    Math.max(1, searchResult?.page ?? 1),
                    tab,
                    pluginHash,
                );
            }} /> : null}
            data={data}
            refreshing={false}
            onRefresh={() => {
                search(query, 1, tab, pluginHash);
            }}
            onEndReached={() => {
                (searchState === RequestStateCode.PARTLY_DONE ||
                    searchState === RequestStateCode.IDLE) &&
                    search(undefined, undefined, tab, pluginHash);
            }}
            numColumns={
                tab === "sheet"
                    ? breakpoint === "expanded" ? 5 : breakpoint === "medium" ? 4 : 3
                    : 1
            }
            contentContainerStyle={
                breakpoint === "compact" ? undefined : styles.listWide
            }
            renderItem={renderItem}
            keyExtractor={keyExtractor}
        />
    );
}

export default memo(ResultWrapper);

const styles = responsiveStyles(() =>
    StyleSheet.create({
    // 宽屏把结果列收进内容宽度，避免专辑/歌单网格摊满整块平板
    listWide: {
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    skeletonWrap: {
        flex: 1,
        paddingHorizontal: rpx(32),
        paddingTop: rpx(16),
    },
    }),
);
