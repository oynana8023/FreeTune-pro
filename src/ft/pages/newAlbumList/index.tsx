/**
 * 新碟速递列表页
 *
 * 首页横向卡片区「全部」的目标页。数据取法统一在 `@ft/core/newReleases`，
 * 与首页那块共用同一份逻辑，避免两处各写一遍取数 + 各自漏 platform。
 * 之前「全部」错链到排行榜页（点进去是榜单，与新碟无关）。
 */
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import Empty from "@ft/base/empty";
import FastImage from "@ft/base/fastImage";
import Loading from "@ft/base/loading";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import { loadNewReleases, toAlbumDetailItem } from "@ft/core/newReleases";
import { useBreakpoint } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { ImgAsset } from "@ft/tokens/assetsConst";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from "@ft/tokens/uiTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { FlashList } from "@shopify/flash-list";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

export default function NewAlbumList() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const breakpoint = useBreakpoint();
    const [albums, setAlbums] = useState<IMusic.IMusicSheetItemBase[]>([]);
    /** 出数据的插件标识：专辑页靠它反查插件 */
    const [albumPlatform, setAlbumPlatform] = useState<string>("");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        loadNewReleases()
            .then(({ items, platform }) => {
                if (!alive) return;
                setAlbums(items);
                setAlbumPlatform(platform);
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, []);

    const columns =
        breakpoint === "expanded" ? 4 : breakpoint === "medium" ? 3 : 2;

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{t("home.albumTitle")}</AppBar>
            {loading ? (
                <Loading />
            ) : (
                <FlashList
                    data={albums}
                    numColumns={columns}
                    extraData={albums}
                    keyExtractor={(item, index) =>
                        `${item.platform ?? ""}-${item.id ?? index}`
                    }
                    ListEmptyComponent={<Empty content={t("newAlbum.empty")} />}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => (
                        <Pressable
                            style={styles.cell}
                            onPress={() =>
                                navigate(ROUTE_PATH.ALBUM_DETAIL, {
                                    albumItem:
                                        toAlbumDetailItem(
                                            item,
                                            albumPlatform || item.platform,
                                        ) as unknown as IAlbum.IAlbumItem,
                                })
                            }>
                            <FastImage
                                style={styles.cover}
                                source={item.coverImg ?? item.artwork}
                                placeholderSource={ImgAsset.albumDefault}
                            />
                            <Text
                                numberOfLines={2}
                                style={[styles.title, { color: palette.text }]}>
                                {item.title ?? t("common.untitledAlbum")}
                            </Text>
                            <Text
                                numberOfLines={1}
                                style={[styles.sub, { color: palette.textTertiary }]}>
                                {item.artist ?? ""}
                            </Text>
                        </Pressable>
                    )}
                />
            )}
            <MusicBar />
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        listContent: {
            paddingHorizontal: rpx(16),
            paddingTop: rpx(8),
            // 底部播放条悬浮：最后一行专辑能滚出胶囊
            paddingBottom: rpx(MUSIC_BAR_RESERVE),
            width: "100%",
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: "center",
        },
        cell: {
            flex: 1,
            padding: rpx(8),
        },
        cover: {
            width: "100%",
            aspectRatio: 1,
            borderRadius: rpx(14),
            backgroundColor: "rgba(0,0,0,0.06)",
        },
        title: {
            fontSize: rpx(26),
            marginTop: rpx(10),
        },
        sub: {
            fontSize: rpx(20),
            marginTop: rpx(4),
        },
    }),
);
