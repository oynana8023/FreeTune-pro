import Empty from "@ft/base/empty";
import HorizontalSafeAreaView from "@ft/base/horizontalSafeAreaView";
import Icon, { IIconName } from "@ft/base/icon";
import ListItem from "@ft/base/listItem";
import MusicList from "@ft/components/musicList";
import { useLocalLibraryList } from "@ft/core/librarySync";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import {
    localMusicSheetId,
    localPluginPlatform,
    RequestStateCode,
} from "@ft/tokens/commonConst";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import { hapticTap } from "@ft/utils/haptics";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { FlashList } from "@shopify/flash-list";
import React, { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { groupLocalMusic } from "./collections";

import type { CollectionView } from "./collections";


const VIEW_ICON: Record<CollectionView, IIconName> = {
    folders: "folder-outline",
    albums: "album-outline",
    artists: "identification",
};


function CollectionRow({ view, title, subtitle, count, onPress }: {
    view: CollectionView;
    title: string;
    subtitle?: string;
    count: number;
    onPress: () => void;
}) {
    const palette = useConceptPalette();
    const { t } = useI18N();

    return (
        <Pressable hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${title} ${t("localMusic.collectionCount", { count })}`}
            onPress={() => {
                hapticTap();
                onPress();
            }}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <ListItem withHorizontalPadding>
                <View style={[styles.iconBox, { backgroundColor: palette.accentSoft }]}>
                    <Icon name={VIEW_ICON[view]} size={rpx(36)} color={palette.accent} />
                </View>
                <ListItem.Content
                    title={title}
                    description={subtitle && subtitle !== title ? subtitle : undefined}
                />
                <ListItem.ListItemText position="right" fontSize="subTitle">
                    {`${count}`}
                </ListItem.ListItemText>
            </ListItem>
        </Pressable>
    );
}


export default function LocalMusicList({ view = "all" }: { view?: "all" | CollectionView }) {
    const musicList = useLocalLibraryList();
    const { t } = useI18N();
    const navigate = useNavigate();

    const groups = useMemo(
        () => (view === "all"
            ? []
            : groupLocalMusic(musicList, view, {
                unknownAlbum: t("common.unknownAlbum"),
                unknownArtist: t("common.unknownArtist"),
                rootFolder: t("localMusic.rootFolder"),
            })),
        [musicList, view, t],
    );

    if (view === "all") {
        return (
            <HorizontalSafeAreaView style={globalStyle.flex1}>
                <MusicList
                    musicList={musicList}
                    showIndex
                    state={RequestStateCode.IDLE}
                    musicSheet={{
                        id: localMusicSheetId,
                        title: t("common.local"),
                        platform: localPluginPlatform,
                        musicList: musicList,
                    }}
                />
            </HorizontalSafeAreaView>
        );
    }

    return (
        <View style={styles.wrapper}>
            <FlashList
                drawDistance={800}
                data={groups}
                keyExtractor={group => `${view}-${group.key}`}
                // 分组视图（专辑/歌手/文件夹）没有列表级空态，扫不到歌时原来是整页空白
                ListEmptyComponent={
                    <Empty content={t("localMusic.emptyCollection")} />
                }
                renderItem={({ item }) => (
                    <CollectionRow
                        view={view}
                        title={item.title}
                        subtitle={item.subtitle}
                        count={item.items.length}
                        onPress={() => {
                            navigate(ROUTE_PATH.LOCAL_COLLECTION_DETAIL, {
                                view,
                                key: item.key,
                                title: item.title,
                            });
                        }}
                    />
                )}
            />
        </View>
    );
}


const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
        flex: 1,
    },
    iconBox: {
        width: rpx(72),
        height: rpx(72),
        borderRadius: rpx(16),
        alignItems: "center",
        justifyContent: "center",
        marginRight: rpx(16),
    },
    }),
);
