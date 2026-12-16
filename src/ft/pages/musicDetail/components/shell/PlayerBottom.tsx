import Icon from "@ft/base/icon";
import { showPanel } from "@ft/components/panels/usePanel";
import { canUseVendorAbility } from "@ft/core/vendor";
import { useBreakpoint } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import usePlayerForeground from "@ft/pages/musicDetail/hooks/usePlayerForeground";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import repeatModeConst from "@ft/tokens/repeatModeConst";
import delay from "@ft/utils/delay";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { musicIsBuffering, musicIsPaused } from "@ft/utils/trackUtils";
import React, { useMemo } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View } from "react-native";



import MusicSheet, { useFavorite } from "@/compat/musicSheet";
import PluginManager from "@/compat/pluginManager";
import TrackPlayer, { useMusicState, useRepeatMode , useCurrentMusic } from "@/compat/trackPlayer";


import SeekBar from "../bottom/seekBar";


interface IProps {
    /** 横屏双栏左栏使用：固定 dp 的紧凑尺寸，避免 rpx 短边基准下控件过高挤出容器 */
    compact?: boolean;
}

/**
 * 播放器共享底部（新布局）
 *
 * 进度条 → 三圆按钮（上一首 / 播放 / 下一首）→ 底栏（循环 / 评论 / 播放列表）。
 * 播放按钮做成大号玻璃圆盘，是效果图的视觉重心。
 */
export default function PlayerBottom({ compact = false }: IProps) {
    const navigate = useNavigate();
    const fg = usePlayerForeground();
    const repeatMode = useRepeatMode();
    const musicState = useMusicState();
    const musicItem = useCurrentMusic();
    const { t } = useI18N();
    const isFavorite = useFavorite(musicItem);
    // 宽屏下收拢控制区宽度并居中，避免进度条/按钮被拉满整行（横屏硬拉伸）
    const isWide = useBreakpoint() !== "compact";

    const supportComment = useMemo(
        () =>
            !!musicItem &&
            !!PluginManager.getByMedia(musicItem)?.supportedMethods.has(
                "getMusicComments",
            ) &&
            canUseVendorAbility(musicItem as any, "comment"),
        [musicItem],
    );

    const toggleRepeat = () => {
        // RN 0.88 不再导出 InteractionManager；等一帧即可达到同等效果
        setTimeout(async () => {
            await delay(20, false);
            TrackPlayer.toggleRepeatMode();
        });
    };

    const openComment = () => {
        if (musicItem) {
            navigate(ROUTE_PATH.MUSIC_COMMENTS, { musicItem });
        }
    };

    const toggleFavorite = () => {
        if (!musicItem) {
            return;
        }
        if (isFavorite) {
            MusicSheet.removeMusic(MusicSheet.defaultSheet.id, musicItem);
        } else {
            MusicSheet.addMusic(MusicSheet.defaultSheet.id, musicItem);
        }
    };

    const openSongOptions = () => {
        if (musicItem) {
            showPanel("MusicItemOptions", {
                musicItem,
                from: ROUTE_PATH.MUSIC_DETAIL,
            });
        }
    };

    const paused = musicIsPaused(musicState);
    // 取源/缓冲中：主按钮显示转圈，避免“点了没反应”
    const buffering = musicIsBuffering(musicState);

    return (
        <View
            style={[
                styles.wrapper,
                isWide && styles.wrapperWide,
                compact && styles.wrapperCompact,
            ]}>
            <SeekBar compact={compact} />

            {/* 主播放区：上一首 / 播放 / 下一首 三圆按钮 */}
            <View style={[styles.controls, compact && styles.controlsCompact]}>
                <Pressable hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t("player.a11y.previous")}
                    onPress={() => TrackPlayer.skipToPrevious()}
                    style={({ pressed }) => [
                        styles.sideBtn,
                        compact && styles.sideBtnCompact,
                        { opacity: pressed ? 0.6 : 1 },
                    ]}>
                    <Icon
                        name="skip-left"
                        size={compact ? rpx(32) : rpx(52)}
                        color={fg.primary}
                    />
                </Pressable>

                <Pressable hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={
                buffering
                    ? t("player.a11y.loading")
                    : paused
                    ? t("player.a11y.play")
                    : t("player.a11y.pause")
            }
                    onPress={() => {
                        if (buffering) {
                            TrackPlayer.pause();
                        } else if (paused) {
                            TrackPlayer.play();
                        } else {
                            TrackPlayer.pause();
                        }
                    }}
                    style={({ pressed }) => [
                        styles.mainBtn,
                        compact && styles.mainBtnCompact,
                        {
                            // 竖屏保留玻璃圆底；横屏 compact 去掉外框，只留图标本身，
                            // 把空间让给封面（用户要求「暂停键外面那层底色容器不要」）
                            backgroundColor: compact
                                ? "transparent"
                                : fg.glassBg,
                            opacity: pressed ? 0.7 : 1,
                        },
                    ]}>
                    {buffering ? (
                        <ActivityIndicator
                            size="small"
                            color={fg.primary}
                        />
                    ) : (
                        <Icon
                            name={paused ? "play" : "pause"}
                            size={compact ? rpx(40) : rpx(72)}
                            color={fg.primary}
                        />
                    )}
                </Pressable>

                <Pressable hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t("player.a11y.next")}
                    onPress={() => TrackPlayer.skipToNext()}
                    style={({ pressed }) => [
                        styles.sideBtn,
                        compact && styles.sideBtnCompact,
                        { opacity: pressed ? 0.6 : 1 },
                    ]}>
                    <Icon
                        name="skip-right"
                        size={compact ? rpx(32) : rpx(52)}
                        color={fg.primary}
                    />
                </Pressable>
            </View>

            {/* 底栏
                竖屏：保持原样（循环 / 评论 / 播放列表，space-between）。
                横屏 compact：补齐 循环 / 收藏 / 评论 / 更多 / 播放列表，
                统一居中等距排列；评论不支持时直接隐藏，不留占位空白。 */}
            {!compact ? (
                /* 竖屏底栏：收藏 / 更多从歌词下方移到这里，分列评论两侧。
                   顺序：循环 / 收藏 / 评论 / 更多 / 播放列表，等距排列。 */
                <View style={styles.bottomRowPortrait}>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t("player.a11y.loopMode")}
                        onPress={toggleRepeat}
                        style={({ pressed }) => [
                            styles.portraitAction,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Icon
                            name={repeatModeConst[repeatMode].icon}
                            size={rpx(40)}
                            color={fg.primary}
                        />
                    </Pressable>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={
                    isFavorite
                        ? t("player.a11y.unlike")
                        : t("player.a11y.like")
                }
                        onPress={toggleFavorite}
                        style={({ pressed }) => [
                            styles.portraitAction,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Icon
                            name={isFavorite ? "heart" : "heart-outline"}
                            size={rpx(40)}
                            color={isFavorite ? fg.accent : fg.primary}
                        />
                    </Pressable>
                    {supportComment ? (
                        <Pressable hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={t("common.comment")}
                            onPress={openComment}
                            style={({ pressed }) => [
                                styles.portraitAction,
                                { opacity: pressed ? 0.6 : 1 },
                            ]}>
                            <Icon
                                name="chat-bubble-oval-left-ellipsis"
                                size={rpx(40)}
                                color={fg.primary}
                            />
                        </Pressable>
                    ) : (
                        <View style={styles.portraitAction} />
                    )}
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t("player.a11y.more")}
                        onPress={openSongOptions}
                        style={({ pressed }) => [
                            styles.portraitAction,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Icon
                            name="ellipsis-vertical"
                            size={rpx(40)}
                            color={fg.primary}
                        />
                    </Pressable>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t("player.a11y.playList")}
                        onPress={() => showPanel("PlayList")}
                        style={({ pressed }) => [
                            styles.portraitAction,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Icon
                            name="playlist"
                            size={rpx(40)}
                            color={fg.primary}
                        />
                    </Pressable>
                </View>
            ) : compact ? (
                <View style={styles.bottomRowCompact}>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t("player.a11y.loopMode")}
                        onPress={toggleRepeat}
                        style={({ pressed }) => [
                            styles.compactAction,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Icon
                            name={repeatModeConst[repeatMode].icon}
                            size={rpx(28)}
                            color={fg.primary}
                        />
                    </Pressable>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={
                    isFavorite
                        ? t("player.a11y.unlike")
                        : t("player.a11y.like")
                }
                        onPress={toggleFavorite}
                        style={({ pressed }) => [
                            styles.compactAction,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Icon
                            name={isFavorite ? "heart" : "heart-outline"}
                            size={rpx(28)}
                            color={isFavorite ? fg.accent : fg.primary}
                        />
                    </Pressable>
                    {supportComment ? (
                        <Pressable hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={t("player.a11y.comment")}
                            onPress={openComment}
                            style={({ pressed }) => [
                                styles.compactAction,
                                { opacity: pressed ? 0.6 : 1 },
                            ]}>
                            <Icon
                                name="chat-bubble-oval-left-ellipsis"
                                size={rpx(28)}
                                color={fg.primary}
                            />
                        </Pressable>
                    ) : null}
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t("player.a11y.more")}
                        onPress={openSongOptions}
                        style={({ pressed }) => [
                            styles.compactAction,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Icon
                            name="ellipsis-vertical"
                            size={rpx(28)}
                            color={fg.primary}
                        />
                    </Pressable>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t("player.a11y.playList")}
                        onPress={() => showPanel("PlayList")}
                        style={({ pressed }) => [
                            styles.compactAction,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <Icon
                            name="playlist"
                            size={rpx(28)}
                            color={fg.primary}
                        />
                    </Pressable>
                </View>
            ) : null}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        paddingBottom: rpx(16),
    },
    wrapperWide: {
        maxWidth: 560,
        alignSelf: "center",
        marginHorizontal: "auto",
    },
    controls: {
        width: "100%",
        height: rpx(160),
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: rpx(80),
    },
    sideBtn: {
        width: rpx(110),
        height: rpx(110),
        alignItems: "center",
        justifyContent: "center",
    },
    mainBtn: {
        width: rpx(150),
        height: rpx(150),
        borderRadius: rpx(75),
        alignItems: "center",
        justifyContent: "center",
        marginHorizontal: rpx(40),
    },
    // 竖屏底栏：5 个操作等距排列，收藏/更多分列评论两侧
    bottomRowPortrait: {
        width: "100%",
        minHeight: rpx(80),
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-evenly",
        paddingHorizontal: rpx(20),
        marginTop: rpx(4),
    },
    portraitAction: {
        minWidth: rpx(64),
        height: rpx(72),
        alignItems: "center",
        justifyContent: "center",
    },
    // ==== 横屏双栏紧凑模式：固定 dp，不受 rpx 短边基准二次缩放 ====
    // 黄金比例重排：主播放键适度缩小(72→64)，侧键缩小(52→48)但拉开水平间距，
    // 三键整体宽度基本不变而视觉更透气；底栏图标放大间距，避免挤成一团。
    wrapperCompact: {
        // 横屏三排（进度 / 三键 / 底栏）整体收紧：原来各留 8~14dp，
        // 叠在矮屏上就是三条大缝，还把封面挤小
        paddingBottom: 0,
        paddingTop: 0,
    },
    controlsCompact: {
        height: 42,
        paddingHorizontal: 24,
        marginTop: 0,
    },
    sideBtnCompact: {
        width: 38,
        height: 38,
    },
    mainBtnCompact: {
        // 无底色容器：尺寸按图标触控区算，比竖屏小很多
        width: 46,
        height: 46,
        borderRadius: 23,
        marginHorizontal: 18,
    },
    bottomRowCompact: {
        width: "100%",
        minHeight: 30,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-evenly",
        marginTop: 0,
        paddingHorizontal: 20,
    },
    compactAction: {
        width: 46,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
    },
    }),
);
