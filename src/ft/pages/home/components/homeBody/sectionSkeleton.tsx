/**
 * 板块骨架屏
 *
 * 首页每个板块独立请求，慢的那个不能拖住快的。数据没回来之前，
 * 这里顶住版式高度，避免「一格格空出来又弹进去」的跳动；
 * 骨架只做呼吸动画，不写文字，也不抢滚动位置。
 *
 * variant 对齐各板块真实版式：
 * - rail  ：横向卡片轨（今日精选 / 新碟）
 * - list  ：竖向长条歌曲行（免费听 / 为你推荐）
 * - circle：歌手墙圆形头像网格
 * - grid  ：MV 墙 16:9 封面网格
 */
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

type Variant = 'rail' | 'list' | 'circle' | 'grid';

interface IProps {
    /** 卡片数量，默认 4 */
    count?: number;
    /** 封面高度（MV 卡更高），默认 140 */
    coverHeight?: number;
    /** 骨架版式，默认 rail */
    variant?: Variant;
}

export default function SectionSkeleton({
    count = 4,
    coverHeight = 140,
    variant = 'rail',
}: IProps) {
    const palette = useConceptPalette();
    const wide = useBreakpoint() !== 'compact';
    const opacity = useRef(new Animated.Value(0.35)).current;
    const fill = { backgroundColor: palette.skeleton };

    useEffect(() => {
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(opacity, {
                    toValue: 0.75,
                    duration: 900,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
                Animated.timing(opacity, {
                    toValue: 0.35,
                    duration: 900,
                    easing: Easing.inOut(Easing.ease),
                    useNativeDriver: true,
                }),
            ]),
        );
        loop.start();
        return () => loop.stop();
    }, [opacity]);

    const items = Array.from({ length: count }, (_, index) => index);

    if (variant === 'list') {
        return (
            <View style={styles.list}>
                {items.map(index => (
                    <Animated.View
                        key={index}
                        style={[styles.listRow, { opacity }]}
                    >
                        <View style={[styles.listCover, fill]} />
                        <View style={styles.listInfo}>
                            <View style={[styles.lineWide, fill]} />
                            <View style={[styles.lineNarrow, fill]} />
                        </View>
                    </Animated.View>
                ))}
            </View>
        );
    }

    if (variant === 'circle') {
        return (
            <View style={styles.grid}>
                {items.map(index => (
                    <Animated.View
                        key={index}
                        style={[
                            styles.circleCell,
                            { width: wide ? '20%' : '25%', opacity },
                        ]}
                    >
                        <View style={[styles.avatar, fill]} />
                        <View style={[styles.nameLine, fill]} />
                    </Animated.View>
                ))}
            </View>
        );
    }

    if (variant === 'grid') {
        return (
            <View style={styles.grid}>
                {items.map(index => (
                    <Animated.View
                        key={index}
                        style={[
                            styles.gridCell,
                            { width: wide ? '33.33%' : '50%', opacity },
                        ]}
                    >
                        <View style={[styles.gridCover, fill]} />
                        <View style={[styles.lineWide, fill]} />
                    </Animated.View>
                ))}
            </View>
        );
    }

    return (
        <View style={styles.row} accessibilityLabel="loading">
            {items.map(index => (
                <Animated.View key={index} style={[styles.card, { opacity }]}>
                    <View
                        style={[
                            styles.cover,
                            { height: rpx(coverHeight), ...fill },
                        ]}
                    />
                    <View style={[styles.lineWide, fill]} />
                    <View style={[styles.lineNarrow, fill]} />
                </Animated.View>
            ))}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        row: {
            flexDirection: 'row',
            paddingHorizontal: rpx(32),
            overflow: 'hidden',
        },
        card: {
            width: rpx(140),
            marginRight: rpx(12),
        },
        cover: {
            width: rpx(140),
            borderRadius: rpx(12),
        },
        lineWide: {
            marginTop: rpx(8),
            height: rpx(10),
            width: '80%',
            borderRadius: rpx(5),
        },
        lineNarrow: {
            marginTop: rpx(6),
            height: rpx(8),
            width: '50%',
            borderRadius: rpx(4),
        },
        list: {
            paddingHorizontal: rpx(32),
        },
        listRow: {
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: rpx(112),
            paddingVertical: rpx(12),
            paddingHorizontal: rpx(8),
        },
        listCover: {
            width: rpx(92),
            height: rpx(92),
            borderRadius: rpx(12),
            marginRight: rpx(18),
        },
        listInfo: {
            flex: 1,
            overflow: 'hidden',
        },
        grid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            paddingHorizontal: rpx(32),
        },
        circleCell: {
            alignItems: 'center',
            marginBottom: rpx(20),
        },
        avatar: {
            width: rpx(120),
            height: rpx(120),
            borderRadius: rpx(60),
        },
        nameLine: {
            marginTop: rpx(10),
            height: rpx(10),
            width: rpx(90),
            borderRadius: rpx(5),
        },
        gridCell: {
            marginBottom: rpx(20),
            paddingRight: rpx(12),
        },
        gridCover: {
            width: '100%',
            aspectRatio: '16 / 9',
            borderRadius: rpx(16),
        },
    }),
);
