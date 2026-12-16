import Text from "@ft/base/appText";
import LinearGradient from "@ft/base/linearGradient";
import { useWindowSize } from "@ft/hooks/useOrientation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    FlatList,
    FlatListProps,
    Image as RNImage,
    StyleSheet,
    View,
} from "react-native";
import Animated, {
    runOnJS,
    useAnimatedReaction,
    useAnimatedScrollHandler,
    useSharedValue,
} from "react-native-reanimated";

import CoverCard from "./coverCard";
import { centeredPadding, resolveCoverFlowMetrics } from "./metrics";

const DEFAULT_BACKDROP = "#0B0B0C";

/**
 * 封面播放列表面板（唱片墙）
 *
 * - 竖屏上下滑、横屏左右滑，轴只由窗口宽高决定；
 * - 滚动位置是唯一的状态源：onScroll 把 offset 写进共享值 scrollX，
 *   每张封面自己算角度/缩放/透明度，全部跑在 UI 线程；
 * - 首尾相接：数据按「三份」平铺，滑进两侧副本后无动画平移一整份，
 *   画面完全一样所以看不见跳变，观感就是无限循环。
 */

export interface CoverFlowPlaylistProps {
    data: readonly IMusic.IMusicItem[];
    /** 进入时先停在当前播放曲 */
    currentItem?: IMusic.IMusicItem | null;
    onItemPress?: (item: IMusic.IMusicItem, index: number) => void;
    onActiveIndexChange?: (index: number) => void;
    /** 低端机 / 车机常亮可关 */
    enableReflection?: boolean;
    /** 必须与列表底色一致，倒影渐隐要用它 */
    backdrop?: string;
}

interface ICoverFlowListProps extends FlatListProps<IMusic.IMusicItem> {
    ref?: React.Ref<FlatList<IMusic.IMusicItem>>;
}

/**
 * reanimated 4 把 Animated.FlatList 声明成 FlatListProps<unknown>，
 * renderItem 的 item 会退化成 unknown。这里把泛型补回来，只影响类型层。
 */
const AnimatedFlatList = Animated.createAnimatedComponent(
    FlatList as unknown as React.ComponentClass<FlatListProps<IMusic.IMusicItem>>,
) as unknown as React.ComponentType<ICoverFlowListProps>;

/** 少于这个数量三份平铺会让人分不清「一圈」有多长，于是不做循环 */
const LOOP_MIN_ITEMS = 3;

export default function CoverFlowPlaylist(props: CoverFlowPlaylistProps) {
    const {
        data,
        currentItem,
        onItemPress,
        onActiveIndexChange,
        enableReflection = true,
        backdrop = DEFAULT_BACKDROP,
    } = props;

    const { width, height } = useWindowSize();
    const metrics = useMemo(
        () =>
            resolveCoverFlowMetrics({
                width,
                height,
                reflection: enableReflection,
            }),
        [width, height, enableReflection],
    );
    const { axis, coverSize, stride, angle, reflectionHeight } = metrics;

    const count = data.length;
    const loop = count >= LOOP_MIN_ITEMS;

    /**
     * 三份平铺：左副本 | 中副本（真正可停留的区间）| 右副本。
     * 平移一整份后内容完全一致，所以看不出跳变。
     */
    const displayData = useMemo(() => {
        if (!loop) return data as IMusic.IMusicItem[];
        return [...data, ...data, ...data] as IMusic.IMusicItem[];
    }, [data, loop]);
    /** 中副本的起始下标 */
    const baseCopy = loop ? count : 0;

    const scrollX = useSharedValue(0);
    const listRef = useRef<FlatList<IMusic.IMusicItem> | null>(null);
    /** 列表可视区（去掉标题栏与安全区后的真实高度/宽度） */
    const [viewport, setViewport] = useState(
        axis === "horizontal" ? width : 0,
    );

    const currentIndex = useMemo(() => {
        if (!currentItem) return 0;
        const index = data.findIndex(
            item =>
                item.id === currentItem.id &&
                item.platform === currentItem.platform,
        );
        return index < 0 ? 0 : index;
    }, [data, currentItem]);

    const activeIndexRef = useRef(currentIndex);
    const [activeIndex, setActiveIndex] = useState(currentIndex);

    const handleActiveIndex = useCallback(
        (index: number) => {
            // 转屏重建列表后要停回用户刚滑到的这张，而不是进面板时的那张
            activeIndexRef.current = index;
            setActiveIndex(index);
            onActiveIndexChange?.(index);
        },
        [onActiveIndexChange],
    );

    /** 绝对下标（三份坐标）→ 业务下标 */
    const normalise = useCallback(
        (absolute: number) => {
            if (!loop) return Math.max(0, Math.min(count - 1, absolute));
            return (((absolute - baseCopy) % count) + count) % count;
        },
        [loop, baseCopy, count],
    );

    /**
     * 封面预取：FlatList 只渲染窗口内的几张，滑到下一张才开始下载，
     * 于是「翻一页等一秒、每张都先露占位图」。这里按并发 6 提前把封面塞进
     * 原生图片缓存，滚动时命中缓存基本是「一翻就到」。
     */
    useEffect(() => {
        const urls = Array.from(
            new Set(
                data
                    .map(item =>
                        typeof item.artwork === "string" ? item.artwork : "",
                    )
                    .filter(Boolean),
            ),
        );
        if (!urls.length) return;
        let cancelled = false;
        let cursor = 0;
        const CONCURRENCY = 6;
        const pump = () => {
            if (cancelled) return;
            const next = urls.slice(cursor, cursor + CONCURRENCY);
            cursor += CONCURRENCY;
            if (!next.length) return;
            Promise.all(
                next.map(url => RNImage.prefetch(url).catch(() => false)),
            ).then(pump);
        };
        pump();
        return () => {
            cancelled = true;
        };
    }, [data]);

    // 只在此处更新标题索引：onMomentumScrollEnd 在慢拖轻放时不会触发
    useAnimatedReaction(
        () =>
            Math.max(
                0,
                Math.min(
                    displayData.length - 1,
                    Math.round(scrollX.value / stride),
                ),
            ),
        (absolute, prev) => {
            if (prev !== null && absolute !== prev) {
                runOnJS(handleActiveIndex)(
                    loop
                        ? ((absolute - count) % count + count) % count
                        : absolute,
                );
            }
        },
        [stride, displayData.length, loop, count],
    );

    /**
     * 轴、可视区、步长任一变化：共享值回到当前曲，再无动画滚回正中。
     * 转屏靠 key={axis} 重建列表（horizontal 是创建期属性），
     * 重建后不做这一步会停在上一次的位置。
     */
    useEffect(() => {
        if (viewport <= 0) return;
        const absolute = activeIndexRef.current + baseCopy;
        scrollX.value = absolute * stride;
        listRef.current?.scrollToOffset({
            offset: absolute * stride,
            animated: false,
        });
    }, [axis, stride, viewport, scrollX, baseCopy]);

    // 外部切歌：自动滚过去，但不要抢用户正在拖的手
    useEffect(() => {
        activeIndexRef.current = currentIndex;
        if (viewport <= 0) return;
        const absolute = currentIndex + baseCopy;
        scrollX.value = absolute * stride;
        listRef.current?.scrollToOffset({
            offset: absolute * stride,
            animated: true,
        });
        setActiveIndex(currentIndex);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentIndex, baseCopy]);

    /**
     * 首尾相接的「隐形跳」：滑进左/右副本后平移一整份。
     * 三份内容完全相同，所以这一下只是把同一张图换个坐标，肉眼看不到。
     * 放在滚动结束（snap 已生效）时做，才不会打断吸附动画。
     */
    const recenter = useCallback(
        (offset: number) => {
            if (!loop) return;
            const absolute = Math.round(offset / stride);
            if (absolute < count / 2) {
                const target = absolute + count;
                scrollX.value = target * stride;
                listRef.current?.scrollToOffset({
                    offset: target * stride,
                    animated: false,
                });
            } else if (absolute >= count * 2.5) {
                const target = absolute - count;
                scrollX.value = target * stride;
                listRef.current?.scrollToOffset({
                    offset: target * stride,
                    animated: false,
                });
            }
        },
        [loop, count, stride, scrollX],
    );

    const onScroll = useAnimatedScrollHandler(event => {
        scrollX.value =
            axis === "horizontal"
                ? event.contentOffset.x
                : event.contentOffset.y;
    });

    const padding = centeredPadding(metrics, viewport);

    const handlePress = useCallback(
        (item: IMusic.IMusicItem, index: number) => {
            onItemPress?.(item, index);
        },
        [onItemPress],
    );

    const renderItem = useCallback(
        ({ item, index }: { item: IMusic.IMusicItem; index: number }) => (
            <View
                style={
                    axis === "horizontal"
                        ? { width: stride, alignItems: "center" }
                        : { height: stride, alignItems: "center" }
                }>
                <CoverCard
                    index={index}
                    artwork={
                        typeof item.artwork === "string" ? item.artwork : undefined
                    }
                    scrollX={scrollX}
                    stride={stride}
                    size={coverSize}
                    angle={angle}
                    axis={axis}
                    backdrop={backdrop}
                    scaleFalloff={metrics.scaleFalloff}
                    opacityFalloff={metrics.opacityFalloff}
                    reflectionHeight={reflectionHeight}
                    reflectionOpacity={metrics.reflectionOpacity}
                    onPress={() => handlePress(item, normalise(index))}
                />
            </View>
        ),
        [
            axis,
            stride,
            coverSize,
            angle,
            backdrop,
            metrics.scaleFalloff,
            metrics.opacityFalloff,
            reflectionHeight,
            metrics.reflectionOpacity,
            scrollX,
            handlePress,
            normalise,
        ],
    );

    const getItemLayout = useCallback(
        (_: ArrayLike<IMusic.IMusicItem> | null | undefined, index: number) => ({
            length: stride,
            offset: stride * index,
            index,
        }),
        [stride],
    );

    const activeItem = data[activeIndex] ?? data[currentIndex];

    return (
        <View style={styles.root}>
            <View
                style={styles.listArea}
                onLayout={e => {
                    const layout = e.nativeEvent.layout;
                    const size =
                        axis === "horizontal" ? layout.width : layout.height;
                    if (size > 0 && Math.abs(size - viewport) > 0.5) {
                        setViewport(size);
                    }
                }}>
                <AnimatedFlatList
                    key={axis}
                    ref={instance => {
                        listRef.current =
                            instance as unknown as FlatList<IMusic.IMusicItem> | null;
                    }}
                    data={displayData}
                    horizontal={axis === "horizontal"}
                    // 旋转与倒影会画出单元格边界，开启裁剪会切掉封面右下角
                    removeClippedSubviews={false}
                    // 窗口收窄：默认 21 屏会把全部封面一起发起下载，越翻越慢
                    windowSize={5}
                    initialNumToRender={5}
                    maxToRenderPerBatch={4}
                    updateCellsBatchingPeriod={50}
                    showsHorizontalScrollIndicator={false}
                    showsVerticalScrollIndicator={false}
                    keyExtractor={(item, index) =>
                        `${item?.platform ?? ""}-${item?.id ?? ""}-${index}`
                    }
                    renderItem={renderItem}
                    getItemLayout={getItemLayout}
                    initialScrollIndex={currentIndex + baseCopy}
                    onScrollToIndexFailed={({ index }) => {
                        listRef.current?.scrollToOffset({
                            offset: index * stride,
                            animated: false,
                        });
                    }}
                    onScroll={onScroll}
                    scrollEventThrottle={16}
                    /*
                     * 磁吸要用 start：内容两侧 padding 已经把「第 i 张居中」换算成
                     * offset = i * stride，再配 center 会被 FlatList 二次居中，
                     * 停下来的位置和手指松手的位置对不上，表现就是「不磁吸 + 不跟手」。
                     */
                    snapToInterval={stride}
                    snapToAlignment="start"
                    decelerationRate="fast"
                    // 首尾相接之后本来就没有「到头」，回弹只会显得廉价
                    bounces={false}
                    overScrollMode="never"
                    onMomentumScrollEnd={e => {
                        recenter(
                            axis === "horizontal"
                                ? e.nativeEvent.contentOffset.x
                                : e.nativeEvent.contentOffset.y,
                        );
                    }}
                    contentContainerStyle={{
                        paddingStart: padding,
                        paddingEnd: padding,
                    }}
                />

                {/* 两端渐隐：循环后不再是「到头」，只留很淡一层暗示边缘 */}
                {axis === "horizontal" ? (
                    <>
                        <LinearGradient
                            pointerEvents="none"
                            colors={[backdrop, "transparent"]}
                            style={[
                                styles.edge,
                                { width: metrics.edgeFadeWidth, left: 0 },
                            ]}
                        />
                        <LinearGradient
                            pointerEvents="none"
                            colors={["transparent", backdrop]}
                            style={[
                                styles.edge,
                                { width: metrics.edgeFadeWidth, right: 0 },
                            ]}
                        />
                    </>
                ) : null}
            </View>

            {/* 底部歌名：跟着 scrollX 推导出的索引走 */}
            <View style={styles.info} pointerEvents="none">
                <Text
                    numberOfLines={1}
                    style={[
                        styles.title,
                        { fontSize: metrics.titleSize, color: "#F4EDE4" },
                    ]}>
                    {activeItem?.title ?? ""}
                </Text>
                {activeItem?.artist ? (
                    <Text
                        numberOfLines={1}
                        style={[
                            styles.subtitle,
                            {
                                fontSize: metrics.subtitleSize,
                                color: "rgba(244,237,228,0.62)",
                            },
                        ]}>
                        {activeItem.artist}
                    </Text>
                ) : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        width: "100%",
    },
    listArea: {
        flex: 1,
        width: "100%",
        justifyContent: "center",
    },
    edge: {
        position: "absolute",
        top: 0,
        bottom: 0,
    },
    info: {
        paddingHorizontal: 24,
        paddingTop: 8,
        paddingBottom: 4,
        alignItems: "center",
    },
    title: {
        fontWeight: "600",
        textAlign: "center",
        includeFontPadding: false,
    },
    subtitle: {
        marginTop: 2,
        textAlign: "center",
        includeFontPadding: false,
    },
});
