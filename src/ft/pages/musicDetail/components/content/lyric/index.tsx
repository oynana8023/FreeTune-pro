import Text from "@ft/base/appText";
import { IconButtonWithGesture } from "@ft/base/iconButton";
import Loading from "@ft/base/loading";
import { showPanel } from "@ft/components/panels/usePanel";
import lyricManager, { useCurrentLyricItem, useLyricState } from "@ft/core/lyricManager";
import useDelayFalsy from "@ft/hooks/useDelayFalsy";
import { useBreakpoint } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import NativeUtils from "@ft/native/utils";
import usePlayerForeground from "@ft/pages/musicDetail/hooks/usePlayerForeground";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import delay from "@ft/utils/delay";
import { IParsedLrcItem } from "@ft/utils/lrcParser";
import { getMediaExtraProperty } from "@ft/utils/mediaExtra";
import PersistStatus from "@ft/utils/persistStatus";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { musicIsPaused } from "@ft/utils/trackUtils";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    LayoutRectangle,
    NativeScrollEvent,
    NativeSyntheticEvent,
    Platform,
    StyleSheet,
    View,
} from "react-native";
import { FlatList, Gesture, GestureDetector, TapGestureHandler } from "react-native-gesture-handler";

import TrackPlayer, { useCurrentMusic, useMusicState } from "@/compat/trackPlayer";


import DraggingTime from "./draggingTime";
import LyricItemComponent from "./lyricItem";
import LyricOperations from "./lyricOperations";


interface IItemHeights {
    blankHeight?: number;
    [k: number]: number;
}

interface IProps {
    onTurnPageClick?: () => void;
    /** 隐藏底部操作栏（A/循环/搜索/译/更多），用于「极简歌词页」：只要歌词滚动 */
    hideOperations?: boolean;
    /** 是否限制歌词行宽并居中。歌词页全屏时可放宽，双栏播放页右栏保持收拢 */
    wideMaxWidth?: number;
    /** 首尾留白占容器宽度比例：默认 0.7（全屏歌词页），双栏右栏用 0.3 防止当前行滚出可视区 */
    blankRatio?: number;
    /** 当前行在可视区里的停靠位置（0=顶部 0.5=居中 1=底部）。越大上方露出的已唱行越多 */
    anchorRatio?: number;
    /** 列表上下外边距（dp）。全屏歌词页默认 48，双栏右栏传 0 才能顶到屏幕上沿 */
    edgeMargin?: number;
    /** 字号倍率：沉浸歌词页放大到 1.35，双栏/播放页保持 1 */
    fontScale?: number;
    /** 非当前行透明度：沉浸态压到 0.35，让当前行成为唯一焦点 */
    dimOpacity?: number;
}

export default function Lyric(props: IProps) {
    const {
        onTurnPageClick,
        hideOperations,
        wideMaxWidth,
        blankRatio = 0.7,
        anchorRatio = 0.5,
        edgeMargin = 48,
        fontScale = 1,
        dimOpacity = 0.6,
    } = props;
    const fg = usePlayerForeground();

    /*
     * 原实现把 ITEM_HEIGHT 与 fontSizeMap 放在模块顶层，rpx 在模块加载时被
     * 求值成常量，折叠展开/分屏/旋转后不会更新，导致拖拽定位错位、字号不跟随。
     * 这里改为在组件内按渲染时求值（组件会随父级尺寸变化重渲染），保证响应式。
     */
    const ITEM_HEIGHT = rpx(92);
    // 直接按当前尺寸求值（rpx 计算极轻），避免 useMemo 空依赖导致的陈旧闭包
    const fontSizeMap: Record<number, number> = {
        0: rpx(24),
        1: rpx(30),
        2: rpx(36),
        3: rpx(42),
    };

    const { loading, meta, lyrics, hasTranslation } =
        useLyricState();
    const currentLrcItem = useCurrentLyricItem();
    const showTranslation = PersistStatus.useValue(
        "lyric.showTranslation",
        false,
    );
    const fontSizeKey = PersistStatus.useValue("lyric.detailFontSize", 1);
    // 同理直接求值，避免窗口尺寸变化后 useMemo 依赖缺失导致的字号不更新
    const fontSizeStyle = {
        fontSize: Math.round(fontSizeMap[fontSizeKey!]! * fontScale),
    };

    const [draggingIndex, setDraggingIndex, setDraggingIndexImmi] =
        useDelayFalsy<number | undefined>(undefined, 2000);
    const musicState = useMusicState();
    const { t } = useI18N();
    const breakpoint = useBreakpoint();

    const [layout, setLayout] = useState<LayoutRectangle>();

    const listRef = useRef<FlatList<IParsedLrcItem> | null>(null);

    const currentMusicItem = useCurrentMusic();
    const associateMusicItem = getMediaExtraProperty(currentMusicItem, "associatedLrc");

    // 是否展示拖拽
    const dragShownRef = useRef(false);

    // 组件是否挂载
    const isMountedRef = useRef(true);

    // 用来缓存高度
    const itemHeightsRef = useRef<IItemHeights>({});

    // 设置空白组件，获取组件高度
    const blankComponent = useMemo(() => {
        return (
            <View
                style={[styles.empty, { paddingTop: `${blankRatio * 100}%` }]}
                onLayout={evt => {
                    itemHeightsRef.current.blankHeight =
                        evt.nativeEvent.layout.height;
                }}
            />
        );
    }, [blankRatio]);

    const handleLyricItemLayout = useCallback(
        (index: number, height: number) => {
            itemHeightsRef.current[index] = height;
        },
        [],
    );

    // 滚到当前item
    const scrollToCurrentLrcItem = useCallback(() => {
        if (!listRef.current) {
            return;
        }
        const currentLyricItem = lyricManager.currentLyricItem;
        const currentLyrics = lyricManager.lyricState?.lyrics;
        if (currentLyricItem?.index === -1 || !currentLyricItem) {
            listRef.current?.scrollToIndex({
                index: 0,
                viewPosition: anchorRatio,
            });
        } else {
            listRef.current?.scrollToIndex({
                index: Math.min(currentLyricItem.index ?? 0, currentLyrics.length - 1),
                viewPosition: anchorRatio,
            });
        }
    }, [anchorRatio]);

    const delayedScrollToCurrentLrcItem = useMemo(() => {
        let sto: number;

        return () => {
            if (sto) {
                clearTimeout(sto);
            }
            sto = setTimeout(() => {
                if (isMountedRef.current) {
                    scrollToCurrentLrcItem();
                }
            }, 200) as any;
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    useEffect(() => {
        // 暂停且拖拽才返回
        if (
            lyrics.length === 0 ||
            draggingIndex !== undefined ||
            (draggingIndex === undefined && musicIsPaused(musicState)) ||
            (lyrics[lyrics.length - 1]?.time ?? 0) < 1
        ) {
            return;
        }
        if (currentLrcItem?.index === -1 || !currentLrcItem) {
            listRef.current?.scrollToIndex({
                index: 0,
                viewPosition: 0.5,
            });
        } else {
            listRef.current?.scrollToIndex({
                index: Math.min(currentLrcItem.index ?? 0, lyrics.length - 1),
                viewPosition: 0.5,
            });
        }
        // 音乐暂停状态不应该影响到滑动，所以不放在依赖里，但是这样写不好。。
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, [currentLrcItem, lyrics, draggingIndex]);

    // 歌词滚动页需要高刷：Android 15+ 默认锁 60Hz，进入歌词页时显式请求最高刷新率。
    // 只请求一次，系统仍可能因省电/温控降帧；失败静默降级不影响播放。
    useEffect(() => {
        if (Platform.OS === "android") {
            NativeUtils.requestHighFrameRate?.();
        }
    }, []);

    useEffect(() => {
        scrollToCurrentLrcItem();
        return () => {
            isMountedRef.current = false;
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    // 开始滚动时拖拽生效
    const onScrollBeginDrag = () => {
        dragShownRef.current = true;
    };

    const onScrollEndDrag = async () => {
        if (draggingIndex !== undefined) {
            setDraggingIndex(undefined);
        }
        dragShownRef.current = false;
    };

    const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (dragShownRef.current) {
            const offset =
                e.nativeEvent.contentOffset.y +
                e.nativeEvent.layoutMeasurement.height / 2;

            const itemHeights = itemHeightsRef.current;
            let height = itemHeights.blankHeight!;
            if (offset <= height) {
                setDraggingIndex(0);
                return;
            }
            for (let i = 0; i < lyrics.length; ++i) {
                height += itemHeights[i] ?? 0;
                if (height > offset) {
                    setDraggingIndex(i);
                    return;
                }
            }
        }
    };

    const onLyricSeekPress = async () => {
        if (draggingIndex !== undefined) {
            const time =
                (lyrics[draggingIndex]?.time ?? 0) + +(meta?.offset ?? 0);
            if (time !== undefined && !isNaN(time)) {
                await TrackPlayer.seekTo(time);
                await TrackPlayer.play();
                setDraggingIndexImmi(undefined);
            }
        }
    };

    const tapGesture = Gesture.Tap()
        .onStart(() => {
            onTurnPageClick?.();
        })
        .runOnJS(true);

    const unlinkTapGesture = Gesture.Tap()
        .onStart(() => {
            if (currentMusicItem) {
                lyricManager.unassociateLyric(currentMusicItem);
            }
        })
        .runOnJS(true);

    return (
        <>
            <GestureDetector gesture={tapGesture}>
                <View style={globalStyle.fwflex1}>
                    {loading ? (
                        <Loading color={fg.primary} />
                    ) : lyrics?.length ? (
                        <FlatList
                            ref={instance => {
                                listRef.current =
                                    instance as unknown as FlatList<IParsedLrcItem> | null;
                            }}
                            onLayout={e => {
                                setLayout(e.nativeEvent.layout);
                            }}
                            viewabilityConfig={{
                                itemVisiblePercentThreshold: 100,
                            }}
                            onScrollToIndexFailed={({ index }) => {
                                delay(120).then(() => {
                                    listRef.current?.scrollToIndex({
                                        index: Math.min(
                                            index ?? 0,
                                            lyrics.length - 1,
                                        ),
                                        viewPosition: anchorRatio,
                                    });
                                });
                            }}
                            fadingEdgeLength={120}
                            ListHeaderComponent={
                                <>
                                    {blankComponent}
                                    <View style={styles.lyricMeta}>
                                        {associateMusicItem ? (
                                            <>
                                                <Text
                                                    style={[
                                                        styles.lyricMetaText,
                                                        fontSizeStyle,
                                                        { color: fg.secondary },
                                                    ]}
                                                    ellipsizeMode="middle"
                                                    numberOfLines={1}>
                                                    {t("lyric.lyricLinkedFrom", {
                                                        platform: associateMusicItem.platform,
                                                        title: associateMusicItem.title || "",
                                                    })}

                                                </Text>

                                                <GestureDetector
                                                    gesture={unlinkTapGesture}>
                                                    <Text
                                                        style={[
                                                            styles.linkText,
                                                            fontSizeStyle,
                                                            { color: fg.accent },
                                                        ]}>
                                                        {t("lyric.unlinkLyric")}
                                                    </Text>
                                                </GestureDetector>
                                            </>
                                        ) : null}
                                    </View>
                                </>
                            }
                            ListFooterComponent={blankComponent}
                            onScrollBeginDrag={onScrollBeginDrag}
                            onMomentumScrollEnd={onScrollEndDrag}
                            onScroll={onScroll}
                            scrollEventThrottle={32}
                            style={[
                                styles.wrapper,
                                { marginVertical: edgeMargin },
                                // 宽屏（折叠内屏/平板/分屏）下限制歌词行宽并居中，
                                // 避免单行过长导致阅读疲劳
                                breakpoint !== "compact"
                                    ? [
                                        styles.wideWrapper,
                                        {
                                            maxWidth:
                                                wideMaxWidth ??
                                                MAX_CONTENT_WIDTH / 2,
                                        },
                                    ]
                                    : null,
                            ]}
                            data={lyrics}
                            initialNumToRender={30}
                            overScrollMode="never"
                            extraData={currentLrcItem}
                            renderItem={({ item, index }) => {
                                let text = item.lrc;
                                if (showTranslation && hasTranslation) {
                                    text += `\n${item?.translation ?? ""}`;
                                }

                                return (
                                    <LyricItemComponent
                                        index={index}
                                        text={text}
                                        fontSize={fontSizeStyle.fontSize}
                                        dimOpacity={dimOpacity}
                                        onLayout={handleLyricItemLayout}
                                        light={draggingIndex === index}
                                        highlight={
                                            currentLrcItem?.index === index
                                        }
                                    />
                                );
                            }}
                        />
                    ) : (
                        <View style={globalStyle.fullCenter}>
                            <Text
                                style={[
                                    styles.white,
                                    fontSizeStyle,
                                    { color: fg.secondary },
                                ]}>
                                {t("lyric.noLyric")}
                            </Text>
                            <TapGestureHandler
                                onActivated={() => {
                                    showPanel("SearchLrc", {
                                        musicItem:
                                            TrackPlayer.currentMusic,
                                    });
                                }}>
                                {/*
                                 * TapGestureHandler 旧 API 要求直接子节点是原生视图：
                                 * AppText 是函数组件且不转发 ref，会导致
                                 * "Failed to obtain view for TapGestureHandler" 崩溃，
                                 * 因此这里包一层 View 作为宿主节点。
                                 */}
                                <View collapsable={false}>
                                    <Text
                                        style={[
                                            styles.searchLyric,
                                            fontSizeStyle,
                                            { color: fg.accent },
                                        ]}>
                                        {t("lyric.searchLyric")}
                                    </Text>
                                </View>
                            </TapGestureHandler>
                        </View>
                    )}
                    {draggingIndex !== undefined && (
                        <View
                            style={[
                                styles.draggingTime,
                                { height: ITEM_HEIGHT },
                                layout?.height
                                    ? {
                                        top:
                                            (layout.height - ITEM_HEIGHT) / 2,
                                    }
                                    : null,
                            ]}>
                            <DraggingTime
                                time={
                                    (lyrics[draggingIndex]?.time ?? 0) +
                                    +(meta?.offset ?? 0)
                                }
                            />
                            <View
                                style={[
                                    styles.singleLine,
                                    { backgroundColor: fg.secondary },
                                ]}
                            />

                            <IconButtonWithGesture
                                style={styles.playIcon}
                                sizeType='normal'
                                name="play"
                                onPress={onLyricSeekPress}
                            />
                        </View>
                    )}
                </View>
            </GestureDetector>
            {hideOperations ? null : (
                <LyricOperations
                    scrollToCurrentLrcItem={delayedScrollToCurrentLrcItem}
                />
            )}
        </>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        marginVertical: rpx(48),
        flex: 1,
    },
    wideWrapper: {
        alignSelf: "center",
    },
    empty: {
        paddingTop: "70%",
    },
    white: {},
    lyricMeta: {
        position: "absolute",
        width: "100%",
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
        left: 0,
        paddingHorizontal: rpx(48),
        bottom: rpx(48),
    },
    lyricMetaText: {
        opacity: 0.8,
        maxWidth: "80%",
    },
    linkText: {
        textDecorationLine: "underline",
    },
    draggingTime: {
        position: "absolute",
        width: "100%",
        top: "40%",
        marginTop: rpx(48),
        paddingHorizontal: rpx(18),
        right: 0,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    singleLine: {
        width: "67%",
        height: 1,
        opacity: 0.4,
    },
    playIcon: {
        width: rpx(100),
        textAlign: "right",
    },
    searchLyric: {
        width: rpx(180),
        marginTop: rpx(14),
        paddingVertical: rpx(10),
        textAlign: "center",
        alignSelf: "center",
        textDecorationLine: "underline",
    },
    }),
);
