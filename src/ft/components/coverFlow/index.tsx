import Text from "@ft/base/appText";
import LinearGradient from "@ft/base/linearGradient";
import { useWindowSize } from "@ft/hooks/useOrientation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    FlatList,
    FlatListProps,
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
 * - 居中靠实测 padding（面板顶部有标题栏、底部有安全区，不能拿窗口尺寸算）。
 */

export interface CoverFlowPlaylistProps {
    data: readonly IMusic.IMusicItem[];
    /** 进入时先停在当前播放曲 */
    currentItem?: IMusic.IMusicItem | null;
    onItemPress?: (item: IMusic.IMusicItem, index: number) => void;
    onActiveIndexChange?: (index: number) => void;
    /** 低端机 / 车机常亮可关 */
    enableReflection?: boolean;
    /** 必须是 6 位 hex，倒影渐隐要用它算；且必须与列表底色一致 */
    backdrop?: string;
}

interface ICoverFlowListProps
    extends FlatListProps<IMusic.IMusicItem> {
    ref?: React.Ref<FlatList<IMusic.IMusicItem>>;
}

/**
 * reanimated 4 把 Animated.FlatList 声明成 FlatListProps<unknown>，
 * renderItem 的 item 会退化成 unknown，每次取字段都要强转。
 * 这里把泛型补回来，只影响类型层，不改运行时。
 */
const AnimatedFlatList = Animated.createAnimatedComponent(
    FlatList as unknown as React.ComponentClass<
        FlatListProps<IMusic.IMusicItem>
    >,
) as unknown as React.ComponentType<ICoverFlowListProps>;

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

    const scrollX = useSharedValue(0);
    const listRef = useRef<FlatList<IMusic.IMusicItem> | null>(null);
    /** 列表可视区（去掉标题栏与安全区后的真实高度/宽度） */
    const [viewport, setViewport] = useState(axis === "horizontal" ? width : 0);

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
            setActiveIndex(index);
            onActiveIndexChange?.(index);
        },
        [onActiveIndexChange],
    );

    // 只在此处更新标题索引：onMomentumScrollEnd 在慢拖轻放时不会触发
    useAnimatedReaction(
        () =>
            Math.max(
                0,
                Math.min(data.length - 1, Math.round(scrollX.value / stride)),
            ),
        (index, prev) => {
            if (prev !== null && index !== prev) {
                runOnJS(handleActiveIndex)(index);
            }
        },
        [stride, data.length],
    );

    /**
     * 轴、可视区、步长任一变化：共享值回到当前曲，再无动画滚回正中。
     * 转屏必须靠 key={axis} 重建列表（horizontal 是创建期属性），
     * 重建后不做这一步会停在上一次的位置。
     */
    useEffect(() => {
        if (viewport <= 0) return;
        const index = activeIndexRef.current;
        scrollX.value = index * stride;
        listRef.current?.scrollToOffset({
            offset: index * stride,
            animated: false,
        });
    }, [axis, stride, viewport, scrollX]);

    // 外部切歌：自动滚过去，但不要抢用户正在拖的手
    useEffect(() => {
        activeIndexRef.current = currentIndex;
        if (viewport <= 0) return;
        scrollX.value = currentIndex * stride;
        listRef.current?.scrollToOffset({
            offset: currentIndex * stride,
            animated: true,
        });
        setActiveIndex(currentIndex);
        // currentIndex 变化才滚，stride 变化交给上面的重建逻辑
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentIndex]);

    const onScroll = useAnimatedScrollHandler(event => {
        scrollX.value =
            metrics.axis === "horizontal"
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
                    onPress={() => handlePress(item, index)}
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
                        listRef.current = instance as unknown as FlatList<IMusic.IMusicItem> | null;
                    }}
                    data={data as IMusic.IMusicItem[]}
                    horizontal={axis === "horizontal"}
                    // 旋转与倒影会画出单元格边界，开启裁剪会切掉封面右下角
                    removeClippedSubviews={false}
                    showsHorizontalScrollIndicator={false}
                    showsVerticalScrollIndicator={false}
                    keyExtractor={(item, index) =>
                        `${item?.platform ?? ""}-${item?.id ?? ""}-${index}`
                    }
                    renderItem={renderItem}
                    getItemLayout={getItemLayout}
                    initialScrollIndex={currentIndex}
                    onScrollToIndexFailed={({ index }) => {
                        listRef.current?.scrollToOffset({
                            offset: index * stride,
                            animated: false,
                        });
                    }}
                    onScroll={onScroll}
                    scrollEventThrottle={16}
                    snapToInterval={stride}
                    snapToAlignment="center"
                    decelerationRate="fast"
                    contentContainerStyle={{
                        paddingStart: padding,
                        paddingEnd: padding,
                    }}
                />

                {/* 两端渐隐：告诉用户「两边还有歌」 */}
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
        // 横屏歌名落在纯黑区，不铺渐变；竖屏同样不做额外压暗，避免压住封面下沿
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
