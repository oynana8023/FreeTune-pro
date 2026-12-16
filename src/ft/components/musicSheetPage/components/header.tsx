import Text from "@ft/base/appText";
import FastImage from "@ft/base/fastImage";
import PlayAllBar from "@ft/components/playAllBar";
import { markSheetFirstImage, markSheetOpen } from "@ft/core/perfBaseline";
import { useI18N } from "@ft/i18n";
import { ImgAsset } from "@ft/tokens/assetsConst";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

interface IHeaderProps {
    musicSheet: IMusic.IMusicSheetItem | null;
    musicList: IMusic.IMusicItem[] | null;
    canStar?: boolean;
    /**
     * row：手机竖屏，封面在左、信息在右（沿用上游排布，只换视觉）
     * column：折叠内屏 / 平板双栏的左侧栏，封面在上、信息在下
     */
    variant?: "row" | "column";
    /** 拉完歌单剩余页：分页歌单「播放全部」要拿整张 */
    loadFullList?: () => Promise<IMusic.IMusicItem[]>;
}

/**
 * 歌单 / 专辑 / 排行榜详情头部（概念版）
 *
 * 上游是「小封面 + 两行文字 + 描述」平铺在卡片色块里，
 * 这里换成大圆角封面 + 柔和阴影 + 主副标题层级，与播放页、首页同一套语言。
 */
export default function Header(props: IHeaderProps) {
    const { t } = useI18N();
    const { musicSheet, musicList, canStar, variant = "row", loadFullList } =
        props;
    const palette = useConceptPalette();
    const [expanded, setExpanded] = useState(false);

    // 「进详情页到首图」的起点：头部一挂载就记，终点是封面首帧回调
    useEffect(() => {
        markSheetOpen();
    }, []);

    const isColumn = variant === "column";
    const coverSize = isColumn ? rpx(340) : rpx(216);
    const count = musicSheet?.worksNum ?? musicList?.length ?? 0;
    const description = musicSheet?.description;

    return (
        <View style={styles.wrapper}>
            <View style={[styles.topRow, isColumn ? styles.topRowColumn : null]}>
                <View
                    style={[
                        styles.coverWrapper,
                        {
                            width: coverSize,
                            height: coverSize,
                            shadowColor: palette.shadow,
                        },
                    ]}>
                    <FastImage
                        style={styles.cover}
                        source={musicSheet?.artwork ?? musicSheet?.coverImg}
                        placeholderSource={ImgAsset.albumDefault}
                        onLoad={markSheetFirstImage}
                    />
                </View>

                <View style={[styles.details, isColumn ? styles.detailsColumn : null]}>
                    <Text
                        numberOfLines={2}
                        accessibilityRole="header"
                        style={[styles.title, { color: palette.text }]}>
                        {musicSheet?.title ?? t("sheet.title")}
                    </Text>
                    <View style={styles.metaRow}>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.meta,
                                { color: palette.textSecondary },
                            ]}>
                            {count ? t("sheet.count", { count }) : t("sheet.noSongs")}
                        </Text>
                        {musicSheet?.artist ? (
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.meta,
                                    styles.metaGap,
                                    { color: palette.textTertiary },
                                ]}>
                                {musicSheet.artist}
                            </Text>
                        ) : null}
                    </View>

                    {description ? (
                        <Pressable hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={expanded ? t("sheet.collapseDesc") : t("sheet.expandDesc")}
                            onPress={() => setExpanded(prev => !prev)}
                            style={styles.descWrapper}>
                            <Text
                                numberOfLines={expanded ? undefined : 3}
                                style={[
                                    styles.desc,
                                    { color: palette.textSecondary },
                                ]}>
                                {description}
                            </Text>
                            <Text
                                style={[
                                    styles.descToggle,
                                    { color: palette.accent },
                                ]}>
                                {expanded ? t("sheet.collapse") : t("sheet.expand")}
                            </Text>
                        </Pressable>
                    ) : null}
                </View>
            </View>

            <PlayAllBar
                canStar={canStar}
                musicList={musicList}
                musicSheet={musicSheet}
                ensureFullList={loadFullList}
            />
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        paddingBottom: rpx(8),
    },
    topRow: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: rpx(32),
        paddingTop: rpx(16),
        paddingBottom: rpx(20),
    },
    topRowColumn: {
        flexDirection: "column",
        alignItems: "flex-start",
        paddingBottom: rpx(12),
    },
    coverWrapper: {
        borderRadius: rpx(28),
        overflow: "hidden",
        shadowOffset: { width: 0, height: rpx(10) },
        shadowOpacity: 0.22,
        shadowRadius: rpx(24),
        elevation: 8,
    },
    cover: {
        width: "100%",
        height: "100%",
    },
    details: {
        flex: 1,
        marginLeft: rpx(28),
    },
    detailsColumn: {
        marginLeft: 0,
        marginTop: rpx(24),
    },
    title: {
        fontSize: rpx(38),
        fontWeight: "700",
        lineHeight: rpx(50),
    },
    metaRow: {
        flexDirection: "row",
        alignItems: "center",
        marginTop: rpx(10),
    },
    meta: {
        fontSize: rpx(24),
    },
    metaGap: {
        marginLeft: rpx(16),
        flexShrink: 1,
    },
    descWrapper: {
        marginTop: rpx(14),
    },
    desc: {
        fontSize: rpx(24),
        lineHeight: rpx(36),
    },
    descToggle: {
        fontSize: rpx(24),
        marginTop: rpx(6),
        fontWeight: "500",
    },
    }),
);
