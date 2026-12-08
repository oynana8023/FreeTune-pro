/**
 * 新碟速递列表页
 *
 * 数据依旧来自音源 `getTopLists()` 的「新碟速递」分组（网易云官方新专辑）。
 * 首页那个横向卡片区的「全部」就进这里，而不是之前的排行榜页
 * ——那是个明显的错链（点进去是榜单，和新碟毫无关系）。
 */
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import Empty from "@ft/base/empty";
import FastImage from "@ft/base/fastImage";
import Loading from "@ft/base/loading";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import { useBreakpoint } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { ImgAsset } from "@ft/tokens/assetsConst";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { trace } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { FlashList } from "@shopify/flash-list";

import PluginManager from "@/compat/pluginManager";

import { toAlbumDetailItem } from "@ft/pages/home/components/homeBody/albumSection";

const ALBUM_GROUP_HINTS = ["新碟", "新专辑", "new album"];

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
        (async () => {
            const plugins =
                PluginManager.getSortedPluginsWithAbility("getTopLists");
            for (const plugin of plugins) {
                try {
                    const groups = await plugin.methods?.getTopLists?.();
                    const group = (groups ?? []).find(g => {
                        const title = String(g?.title ?? "").toLowerCase();
                        return ALBUM_GROUP_HINTS.some(hint =>
                            title.includes(hint.toLowerCase()),
                        );
                    });
                    const list = (group?.data ?? []).filter(item => item?.id);
                    trace("[newAlbum] " + plugin.hash + " albums=" + list.length);
                    if (list.length) {
                        if (alive) {
                            setAlbums(list);
                            setAlbumPlatform(String(plugin.platform ?? ""));
                        }
                        return;
                    }
                } catch {
                    // 换下一个音源
                }
            }
            if (alive) setAlbums([]);
        })().finally(() => {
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
