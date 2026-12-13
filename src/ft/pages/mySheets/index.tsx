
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

import MusicSheet, { useSheetsBase } from "@/compat/musicSheet";

/**
 * 我的歌单（独立二级页面）
 *
 * 与竖屏「我的」页的「我的歌单」页签同源：本地歌单 useSheetsBase()，
 * 过滤掉默认「我喜欢」。点击进本地歌单详情 LOCAL_SHEET_DETAIL。
 * 横屏桌面侧栏以独立导航入口进入本页，右侧形成一整块独立页面。
 */
export default function MySheets() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const sheets = useSheetsBase();
    const mySheets = sheets.filter(
        it => it.id !== MusicSheet.defaultSheet.id,
    );

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar
                withStatusBar
                actions={[
                    {
                        icon: "plus",
                        onPress: () => showPanel("CreateMusicSheet"),
                    },
                    {
                        icon: "inbox-arrow-down",
                        onPress: () => showPanel("ImportMusicSheet"),
                    },
                ]}>
                {t("mySheets.title")}
            </AppBar>
            <FlashList
                drawDistance={800}
                data={mySheets}
                extraData={mySheets}
                ListEmptyComponent={
                    <Empty content={t("mySheets.empty")} />
                }
                renderItem={({ item: sheet }) => (
                    <ListItem
                        heightType="big"
                        withHorizontalPadding
                        onPress={() => {
                            navigate(ROUTE_PATH.LOCAL_SHEET_DETAIL, {
                                id: sheet.id,
                            });
                        }}>
                        <ListItem.ListItemImage
                            uri={sheet.coverImg ?? sheet.artwork}
                            fallbackImg={ImgAsset.albumDefault}
                        />
                        <ListItem.Content
                            title={sheet.title ?? t("sheet.untitled")}
                            description={t("sheet.count", { count: sheet.worksNum ?? 0 })}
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
        // 底部播放条悬浮：留出 150rpx，最后一张歌单能滚出胶囊
        paddingBottom: rpx(MUSIC_BAR_RESERVE),
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    bar: {
        width: "100%",
    },
});
