
import Text from "@ft/base/appText";
import FastImage from "@ft/base/fastImage";
import Icon from "@ft/base/icon";
import { useI18N } from "@ft/i18n";
import { ImgAsset } from "@ft/tokens/assetsConst";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { useDiscoverDataVersion } from "@ft/utils/discoverPrefetch";
import {
    ensureGenreBlindBoxes,
    getGenreBlindBoxesSync,
    IGenreBlindBox,
    pickBlindBox,
    pickBlindBoxByGenre,
} from "@ft/utils/genreBlindBox";
import { errorLog } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import TrackPlayer from "@/compat/trackPlayer";

interface IProps {
    refreshToken?: number;
    onRefreshDone?: () => void;
}

/**
 * 曲风盲盒 · 随机心动（暖阳主题）
 *
 * 全音源通用：曲风与曲目来自 genreBlindBox 运行时适配层，
 * 不写死任何音源。冷启动读缓存秒出，后台静默刷新。
 * - 点整张卡/播放键：一键播放整个盲盒曲目
 * - 点封面：换一批（换一个曲风盲盒）
 * - 无可识别曲风来源时：优雅隐藏整块，不占位、不报错
 */
export default function GenreBlindBoxCard({ refreshToken = 0, onRefreshDone }: IProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const [boxes, setBoxes] = useState<IGenreBlindBox[]>(() => getGenreBlindBoxesSync());
    /** 定时器里读取最新曲风池，避免闭包拿到旧的 boxes */
    const boxesRef = useRef(boxes);
    boxesRef.current = boxes;
    const [current, setCurrent] = useState<IGenreBlindBox | null>(() =>
        pickBlindBox(getGenreBlindBoxesSync()),
    );
    const dataVersion = useDiscoverDataVersion();
    const onRefreshDoneRef = useRef(onRefreshDone);
    onRefreshDoneRef.current = onRefreshDone;

    const reload = useCallback((notify = false) => {
        ensureGenreBlindBoxes()
            .then(list => {
                if (!list.length) return;
                setBoxes(list);
                setCurrent(prev => prev ?? pickBlindBox(list));
            })
            .catch(e => errorLog("曲风盲盒加载失败", e))
            .finally(() => {
                // 即使没有可识别曲风（组件会 return null），也要通知刷新完成，
                // 否则下拉刷新会一直等这个板块。
                if (notify) onRefreshDoneRef.current?.();
            });
    }, []);

    // 冷启动/预热数据落地后更新
    useEffect(() => {
        if (dataVersion > 0) {
            const latest = getGenreBlindBoxesSync();
            if (latest.length) {
                setBoxes(latest);
                setCurrent(prev => prev ?? pickBlindBox(latest));
            }
        }
    }, [dataVersion]);

    // 下拉刷新
    useEffect(() => {
        if (refreshToken > 0) {
            reload(true);
        }
    }, [refreshToken, reload]);

    // 首次挂载后台拉取
    useEffect(() => {
        reload(false);
    }, [reload]);

    const changeOne = useCallback(() => {
        // 优先换到「不同曲风」，避免连点几次还是同一个曲风
        const next = pickBlindBoxByGenre(boxes, current?.genreId);
        if (next) setCurrent(next);
    }, [boxes, current?.genreId]);

    // 自动轮换：用户反馈「等半天才换一个太单调」，改为 25 秒自动换一个曲风
    useEffect(() => {
        const timer = setInterval(() => {
            setCurrent(prev => pickBlindBoxByGenre(boxesRef.current, prev?.genreId));
        }, 25000);
        return () => clearInterval(timer);
    }, []);

    const playAll = () => {
        const first = current?.musicList?.[0];
        if (first && current?.musicList?.length) {
            // 播第一首，并把整个盲盒曲目设为播放列表（顺序播放）
            TrackPlayer.playWithReplacePlayList(first, current.musicList);
        }
    };

    const previewSongs = useMemo(
        () => (current?.musicList ?? []).slice(0, 3),
        [current],
    );

    // 没有任何曲风来源（用户音源都不含可识别曲风）：整块不渲染
    if (!current) return null;

    return (
        <Pressable hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("home.genreBlindBox")}
            onPress={playAll}
            style={({ pressed }) => [
                styles.wrapper,
                { opacity: pressed ? 0.92 : 1 },
            ]}>
            <View style={[styles.card, { backgroundColor: palette.surfaceMuted }]}>
                {/* 左：封面（点封面换一批，阻止冒泡到整卡播放） */}
                <Pressable hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t("home.genreBlindBox.switch")}
                    onPress={changeOne}
                    style={({ pressed }) => [
                        styles.coverWrap,
                        { opacity: pressed ? 0.75 : 1 },
                    ]}>
                    <FastImage
                        style={styles.cover}
                        source={current.cover}
                        placeholderSource={ImgAsset.albumDefault}
                    />
                    <View style={styles.coverLabel}>
                        <Text style={styles.coverLabelText}>{t(current.nameKey)}</Text>
                    </View>
                </Pressable>

                {/* 右：曲风名 + 曲目 + 文案 + 播放键 */}
                <View style={styles.info}>
                    <View style={styles.headRow}>
                        <Text
                            numberOfLines={1}
                            style={[styles.title, { color: palette.text }]}>
                            {t("home.genreBlindBox")} · {t("home.genreBlindBox.subtitle")}
                        </Text>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("home.genreBlindBox.switch")}
                            onPress={changeOne}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            style={({ pressed }) => [
                                styles.switchGenreBtn,
                                { opacity: pressed ? 0.6 : 1 },
                            ]}>
                            <Icon
                                name="shuffle"
                                size={rpx(22)}
                                color={palette.accent}
                            />
                            <Text
                                style={[
                                    styles.switchGenreText,
                                    { color: palette.accent },
                                ]}>
                                {t("home.genreBlindBox.switch")}
                            </Text>
                        </Pressable>
                        <View
                            style={[
                                styles.genreTag,
                                { backgroundColor: palette.accentSoft },
                            ]}>
                            <Text
                                style={[styles.genreTagText, { color: palette.accent }]}>
                                {t(current.nameKey)}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.songs}>
                        {previewSongs.map((song, i) => (
                            <View key={`${song.platform}-${song.id}-${i}`} style={styles.songRow}>
                                <View
                                    style={[
                                        styles.songDot,
                                        { backgroundColor: palette.accent },
                                    ]}
                                />
                                <Text
                                    numberOfLines={1}
                                    style={[styles.songText, { color: palette.text }]}>
                                    {song.title}
                                    <Text style={[styles.songArtist, { color: palette.textTertiary }]}>
                                        {` − ${song.artist ?? t("common.unknownArtist")}`}
                                    </Text>
                                </Text>
                            </View>
                        ))}
                    </View>

                    <View style={styles.bottomRow}>
                        <Text
                            numberOfLines={1}
                            style={[styles.desc, { color: palette.textSecondary }]}>
                            {t(current.descKey)}
                        </Text>
                        <Pressable hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={t("home.genreBlindBox")}
                            onPress={playAll}
                            style={({ pressed }) => [
                                styles.playBtn,
                                { opacity: pressed ? 0.7 : 1 },
                            ]}>
                            <Icon name="play" size={rpx(22)} color={palette.accentDeep} />
                        </Pressable>
                    </View>
                </View>
            </View>
        </Pressable>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        paddingHorizontal: rpx(32),
        marginTop: rpx(8),
    },
    card: {
        flexDirection: "row",
        borderRadius: rpx(28),
        padding: rpx(22),
        alignItems: "center",
    },
    coverWrap: {
        width: rpx(190),
        height: rpx(190),
        borderRadius: rpx(20),
        overflow: "hidden",
        position: "relative",
    },
    cover: {
        width: "100%",
        height: "100%",
    },
    coverLabel: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
        paddingVertical: rpx(8),
        alignItems: "center",
        backgroundColor: "rgba(59,46,37,0.45)",
    },
    coverLabelText: {
        color: "#FFF7EC",
        fontSize: rpx(20),
        fontWeight: "800",
        letterSpacing: rpx(2),
    },
    info: {
        flex: 1,
        marginLeft: rpx(24),
        alignSelf: "stretch",
        justifyContent: "space-between",
    },
    headRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    title: {
        fontSize: rpx(28),
        fontWeight: "800",
    },
    switchGenreBtn: {
        flexDirection: "row",
        alignItems: "center",
        marginRight: rpx(12),
    },
    switchGenreText: {
        fontSize: rpx(22),
        marginLeft: rpx(6),
    },
    genreTag: {
        paddingHorizontal: rpx(14),
        paddingVertical: rpx(5),
        borderRadius: rpx(999),
        marginLeft: rpx(8),
    },
    genreTagText: {
        fontSize: rpx(18),
        fontWeight: "700",
    },
    songs: {
        marginTop: rpx(12),
        marginBottom: rpx(8),
    },
    songRow: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: rpx(8),
    },
    songDot: {
        width: rpx(8),
        height: rpx(8),
        borderRadius: rpx(4),
        marginRight: rpx(12),
    },
    songText: {
        flex: 1,
        fontSize: rpx(21),
        fontWeight: "600",
    },
    songArtist: {
        fontSize: rpx(18),
        fontWeight: "400",
    },
    bottomRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    desc: {
        flex: 1,
        fontSize: rpx(18),
        marginRight: rpx(12),
    },
    playBtn: {
        width: rpx(58),
        height: rpx(58),
        borderRadius: rpx(29),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(223,123,69,0.16)",
    },
    }),
);
