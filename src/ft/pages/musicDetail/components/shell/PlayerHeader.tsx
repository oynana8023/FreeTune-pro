import Text from "@ft/base/appText";
import FastImage from "@ft/base/fastImage";
import Icon from "@ft/base/icon";
import { showPanel } from "@ft/components/panels/usePanel";
import { useBreakpoint } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import usePlayerForeground from "@ft/pages/musicDetail/hooks/usePlayerForeground";
import { ImgAsset } from "@ft/tokens/assetsConst";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { musicIsPaused } from "@ft/utils/trackUtils";
import { useNavigation } from "@react-navigation/native";
import React, { useCallback } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import TrackPlayer, {
    useCurrentMusic,
    useMusicQuality,
    useMusicState,
    useSourceOrigin,
} from "@/compat/trackPlayer";


/** 音质 key 到 i18n 文案 key 的映射（供胶囊展示，as const 保留字面量类型） */
const QUALITY_I18N_KEY = {
    low: "musicQuality.low",
    standard: "musicQuality.standard",
    high: "musicQuality.high",
    super: "musicQuality.super",
} as const;

/** 出链平台 → i18n 文案 key（换源标注用；不认识的平台就不标） */
const ORIGIN_I18N_KEY: Record<string, string> = {
    netease: "platform.netease",
    qq: "platform.qq",
    kugou: "platform.kugou",
    kuwo: "platform.kuwo",
    migu: "platform.migu",
    bilibili: "platform.bilibili",
};

interface IProps {
    /** 点右上角方形封面：播放页进歌词页，歌词页返回播放页 */
    onCoverPress?: () => void;
}

/**
 * 播放器共享顶部栏（新布局）
 *
 * 左：圆形收起按钮（向下箭头）｜中：歌名 + 歌手｜右：方形封面缩略图。
 * 播放页 / 歌词页共用，颜色走暖阳前景 token，不强改效果图配色。
 */
export default function PlayerHeader(props: IProps) {
    const { onCoverPress } = props;
    const navigation = useNavigation();
    const musicItem = useCurrentMusic();
    const fg = usePlayerForeground();
    const musicState = useMusicState();
    const quality = useMusicQuality();
    const origin = useSourceOrigin();
    const i18n = useI18N();
    // 换源标注：只有真的换了源才显示「来自 XX（换源）」，没换不占位
    const originLabel =
        origin?.swapped && origin.origin && ORIGIN_I18N_KEY[origin.origin]
            ? i18n.t(ORIGIN_I18N_KEY[origin.origin] as never)
            : "";
    // 宽屏（横屏/折叠展开/平板）下收拢顶栏内容并居中，避免返回键/歌名/封面
    // 三段被拉到屏幕两端（竖屏硬拉成横条的典型症状）。
    const isWide = useBreakpoint() !== "compact";

    // 换源到网易云时，原平台（QQ）的封面常常 404，插件会把实际出链方的封面带上来顶上
    const artwork =
        (origin?.swapped ? origin.artwork : undefined) ||
        (typeof musicItem?.artwork === "string" ? musicItem.artwork : undefined);

    /** 点击音质胶囊：打开音质切换面板（切换成功后胶囊会自动刷新） */
    const handleQualityPress = useCallback(() => {
        if (!musicItem) {
            return;
        }
        showPanel("MusicQuality", {
            musicItem,
            type: "play",
            async onQualityPress(nextQuality: IMusic.IQualityKey) {
                return TrackPlayer.changeQuality(nextQuality);
            },
        });
    }, [musicItem]);

    return (
        <View style={[styles.header, isWide && styles.headerWide]}>
            {/* 圆形收起按钮：向下箭头 */}
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={i18n.t("player.a11y.collapse")}
                onPress={() => navigation.goBack()}
                style={({ pressed }) => [
                    styles.roundBtn,
                    {
                        backgroundColor: fg.glassBg,
                        opacity: pressed ? 0.6 : 1,
                    },
                ]}>
                <Icon
                    name="arrow-left"
                    size={rpx(38)}
                    color={fg.primary}
                />
            </Pressable>

            {/* 居中歌名（含当前音质胶囊）+ 歌手 */}
            <View style={styles.titleGroup}>
                <View style={styles.titleRow}>
                    <Text
                        numberOfLines={1}
                        style={[styles.title, { color: fg.primary }]}>
                        {musicItem?.title ?? "--"}
                    </Text>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={i18n.t("player.a11y.quality", {
                            quality: i18n.t(QUALITY_I18N_KEY[quality]),
                        })}
                        onPress={handleQualityPress}
                        style={({ pressed }) => [
                            styles.qualityBadge,
                            {
                                backgroundColor: fg.glassBg,
                                borderColor: fg.accent,
                                opacity: pressed ? 0.6 : 1,
                            },
                        ]}>
                        <Text
                            style={[styles.qualityText, { color: fg.accent }]}>
                            {i18n.t(QUALITY_I18N_KEY[quality])}
                        </Text>
                    </Pressable>
                </View>
                <Text
                    numberOfLines={1}
                    style={[styles.artist, { color: fg.secondary }]}>
                    {musicItem?.artist ?? ""}
                    {originLabel
                        ? ` · ${i18n.t("player.sourceSwapped", { source: originLabel })}`
                        : ""}
                    {musicIsPaused(musicState)
                        ? ""
                        : ` · ${i18n.t("player.nowPlaying")}`}
                </Text>
            </View>

            {/* 右上角方形封面 */}
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={i18n.t("player.a11y.coverToggle")}
                onPress={onCoverPress}
                style={({ pressed }) => [
                    styles.coverBtn,
                    { opacity: pressed ? 0.6 : 1 },
                ]}>
                <FastImage
                    style={styles.cover}
                    source={artwork}
                    placeholderSource={ImgAsset.albumDefault}
                />
            </Pressable>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    header: {
        width: "100%",
        height: rpx(150),
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: rpx(24),
    },
    // 宽屏下不让标题区无限伸展：限制最大宽度并居中，
    // 使返回键/歌名/封面保持紧凑成组，而不是被拉到两端。
    headerWide: {
        maxWidth: 560,
        alignSelf: "center",
        marginHorizontal: "auto",
    },
    roundBtn: {
        width: rpx(88),
        height: rpx(88),
        borderRadius: rpx(44),
        alignItems: "center",
        justifyContent: "center",
    },
    titleGroup: {
        flex: 1,
        alignItems: "center",
        marginHorizontal: rpx(16),
    },
    titleRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        maxWidth: "100%",
    },
    title: {
        fontSize: rpx(34),
        fontWeight: "700",
        includeFontPadding: false,
        flexShrink: 1,
    },
    qualityBadge: {
        marginLeft: rpx(12),
        paddingHorizontal: rpx(12),
        paddingVertical: rpx(2),
        borderRadius: rpx(8),
        borderWidth: rpx(1),
        flexShrink: 0,
    },
    qualityText: {
        fontSize: rpx(20),
        fontWeight: "600",
        includeFontPadding: false,
        lineHeight: rpx(28),
    },
    artist: {
        fontSize: rpx(22),
        marginTop: rpx(6),
        includeFontPadding: false,
    },
    coverBtn: {
        width: rpx(88),
        height: rpx(88),
        borderRadius: rpx(16),
        overflow: "hidden",
    },
    cover: {
        width: "100%",
        height: "100%",
    },
    }),
);
