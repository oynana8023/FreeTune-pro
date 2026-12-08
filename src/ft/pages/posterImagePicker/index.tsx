/**
 * 海报底图选择页（二级页面）
 *
 * 自动拉当前歌手的写真/专辑封面/头像（网易云有 1v1 写真，其它源是头像兜底），
 * 点一张即写回海报草稿并返回。用户不需要自己搜索。
 */
import FastImage from "@ft/base/fastImage";
import Icon from "@ft/base/icon";
import ThemeText from "@ft/base/themeText";
import { getArtistImages } from "@ft/core/artistImages";
import { writePosterDraft, songKeyOf } from "@ft/core/posterDraft";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from "react-native";

export default function PosterImagePicker() {
    const { musicItem } = useParams<"poster-image">();
    const navigation = useNavigation<any>();
    const { t } = useI18N();
    const palette = useConceptPalette();
    const [images, setImages] = useState<import("@ft/core/artistImages").IArtistImage[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        getArtistImages(String(musicItem?.artist ?? ""))
            .then(list => {
                if (alive) setImages(list);
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [musicItem]);

    const pick = (url: string) => {
        writePosterDraft(songKeyOf(musicItem), { bgUrl: url });
        navigation.goBack();
    };

    return (
        <View style={styles.root}>
            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Icon name="arrow-left" size={rpx(36)} color={palette.text} />
                </Pressable>
                <ThemeText fontSize="title" fontWeight="bold">
                    {t("posterImage.title")}
                </ThemeText>
                <View style={styles.backBtn} />
            </View>

            {loading ? (
                <View style={styles.empty}>
                    <ActivityIndicator color={palette.accent} />
                    <ThemeText style={styles.tip}>{t("posterImage.loading")}</ThemeText>
                </View>
            ) : images.length ? (
                <ScrollView contentContainerStyle={styles.grid}>
                    {images.map(image => (
                        <Pressable
                            key={image.id}
                            onPress={() => pick(image.url)}
                            style={styles.cell}>
                            <FastImage
                                style={styles.thumb}
                                source={image.url}
                            />
                            <ThemeText
                                numberOfLines={1}
                                style={styles.cellText}>
                                {image.title ??
                                    t(`posterImage.kind.${image.kind}`)}
                            </ThemeText>
                        </Pressable>
                    ))}
                </ScrollView>
            ) : (
                <View style={styles.empty}>
                    <ThemeText style={styles.tip}>
                        {t("posterImage.empty")}
                    </ThemeText>
                </View>
            )}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        root: { flex: 1 },
        header: {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: rpx(20),
            paddingTop: rpx(16),
            paddingBottom: rpx(12),
        },
        backBtn: { width: rpx(64), height: rpx(64), justifyContent: "center" },
        grid: {
            flexDirection: "row",
            flexWrap: "wrap",
            paddingHorizontal: rpx(12),
            paddingBottom: rpx(48),
        },
        cell: { width: "33.33%", padding: rpx(8) },
        thumb: { width: "100%", aspectRatio: 1, borderRadius: rpx(12) },
        cellText: { marginTop: rpx(6), fontSize: rpx(18), opacity: 0.7 },
        empty: { flex: 1, alignItems: "center", justifyContent: "center" },
        tip: { marginTop: rpx(16), opacity: 0.7, paddingHorizontal: rpx(40), textAlign: "center" },
    }),
);
