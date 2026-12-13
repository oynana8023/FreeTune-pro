
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import Empty from "@ft/base/empty";
import ListItem from "@ft/base/listItem";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import { showPanel } from "@ft/components/panels/usePanel";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { ImgAsset } from "@ft/tokens/assetsConst";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from "@ft/tokens/uiTokens";
import rpx from "@ft/utils/rpx";
import { FlashList } from "@shopify/flash-list";
import React from "react";
import { StyleSheet, View } from "react-native";

import { useStarredSheets } from "@/compat/musicSheet";

/**
 * 收藏歌单列表
 *
 * 收藏的歌单来自插件源，数据存在 starredMusicSheetsAtom 里，
 * 与本地歌单（useSheetsBase）不是同一份数据，必须走插件歌单详情页。
 */
export default function StarredSheets() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const starredSheets = useStarredSheets();

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar
                withStatusBar
                actions={[
                    {
                        icon: "pencil-square",
                        accessibilityLabel: t("playlistEditor.title"),
                        onPress: () =>
                            showPanel("PlaylistEditor", {
                                scope: "starred",
                                sheets: starredSheets,
                            }),
                    },
                ]}>{t("starredSheets.title")}</AppBar>
            <FlashList
                drawDistance={800}
                data={starredSheets}
                extraData={starredSheets}
                ListEmptyComponent={<Empty content={t("starredSheets.empty")} />}
                renderItem={({ item: sheet }) => (
                    <ListItem
                        heightType="big"
                        withHorizontalPadding
                        onPress={() => {
                            navigate(ROUTE_PATH.PLUGIN_SHEET_DETAIL, {
                                sheetInfo: sheet,
                            });
                        }}>
                        <ListItem.ListItemImage
                            uri={sheet.coverImg ?? sheet.artwork}
                            fallbackImg={ImgAsset.albumDefault}
                        />
                        <ListItem.Content
                            title={sheet.title ?? t("sheet.untitled")}
                            description={sheet.artist ?? ""}
                        />
                    </ListItem>
                )}
                contentContainerStyle={styles.listContent}
            />
            <View style={styles.bar}>
                <MusicBar />
            </View>
        </VerticalSafeAreaView>
    );
}

const styles = StyleSheet.create({
    listContent: {
        // 底部播放条悬浮：留出 150rpx
        paddingBottom: rpx(MUSIC_BAR_RESERVE),
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    bar: {
        width: "100%",
    },
});
