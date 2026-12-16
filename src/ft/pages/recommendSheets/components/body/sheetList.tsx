import ListEmpty from "@ft/base/listEmpty";
import ListFooter from "@ft/base/listFooter";
import SheetItem from "@ft/components/mediaItem/sheetItem";
import { useBreakpoint } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import useRecommendSheets from "@ft/pages/recommendSheets/hooks/useRecommendSheets";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import { FlashList } from "@shopify/flash-list";
import React, { memo, useCallback, useState } from "react";
import { RefreshControl, StyleSheet } from "react-native";



interface ISheetListProps {
    tag: ICommon.IUnique;
    pluginHash: string;
}

function SheetList(props: ISheetListProps) {
    const { tag, pluginHash } = props ?? {};
    const palette = useConceptPalette();
    const { t } = useI18N();

    const [query, sheets, status, refresh] = useRecommendSheets(
        pluginHash,
        tag,
    );
    const [refreshing, setRefreshing] = useState(false);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await refresh();
        } finally {
            setRefreshing(false);
        }
    }, [refresh]);

    function renderItem({ item }: { item: IMusic.IMusicSheetItemBase }) {
        return <SheetItem sheetInfo={item} pluginHash={pluginHash} />;
    }
    // 响应式列数：小屏 3 列；折叠内屏/阔直板/横屏 4 列；平板/大屏展开 5 列
    const breakpoint = useBreakpoint();
    const numColumns = breakpoint === "expanded" ? 5 : breakpoint === "medium" ? 4 : 3;

    const keyExtractor = useCallback(
        (item: IMusic.IMusicSheetItemBase, i: number) => `${i}-${item.platform}-${item.id}`,
        [],
    );

    return (
        <FlashList
                drawDistance={800}
            ListEmptyComponent={<ListEmpty state={status} onRetry={query} />}
            ListFooterComponent={
                sheets.length ? (
                    <ListFooter state={status} onRetry={query} />
                ) : null
            }
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[palette.accent]}
                    tintColor={palette.accent}
                    title={t("recommendSheet.refreshing")}
                    titleColor={palette.textSecondary}
                />
            }
            onEndReached={() => {
                query();
            }}
            onEndReachedThreshold={0.1}
            contentContainerStyle={
                breakpoint === "compact" ? undefined : styles.listWide
            }
            numColumns={numColumns}
            renderItem={renderItem}
            data={sheets}
            keyExtractor={keyExtractor}
        />
    );
}

export default memo(
    SheetList,
    (prev, curr) =>
        prev.tag.id === curr.tag.id && prev.pluginHash === curr.pluginHash,
);

const styles = StyleSheet.create({
    // 宽屏把网格收进内容宽度，避免 5 列卡片摊满整块平板
    listWide: {
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
});
