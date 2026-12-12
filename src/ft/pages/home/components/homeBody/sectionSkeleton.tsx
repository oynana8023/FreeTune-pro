/**
 * 板块骨架屏
 *
 * 首页每个板块独立请求，慢的那个不能拖住快的。数据没回来之前，
 * 这里顶住版式高度，避免「一格格空出来又弹进去」的跳动；
 * 骨架只做呼吸动画，不写文字，也不抢滚动位置。
 */
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

interface IProps {
    /** 卡片数量，默认 4 */
    count?: number;
    /** 封面高度（MV 卡更高），默认 140 */
    coverHeight?: number;
}

export default function SectionSkeleton({
    count = 4,
    coverHeight = 140,
}: IProps) {
    const opacity = useRef(new Animated.Value(0.35)).current;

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

    return (
        <View style={styles.row} accessibilityLabel="loading">
            {Array.from({ length: count }, (_, index) => (
                <Animated.View key={index} style={[styles.card, { opacity }]}>
                    <View
                        style={[styles.cover, { height: rpx(coverHeight) }]}
                    />
                    <View style={styles.lineWide} />
                    <View style={styles.lineNarrow} />
                </Animated.View>
            ))}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        row: {
            flexDirection: 'row',
            paddingHorizontal: rpx(16),
            overflow: 'hidden',
        },
        card: {
            width: rpx(140),
            marginRight: rpx(12),
        },
        cover: {
            width: rpx(140),
            borderRadius: rpx(12),
            backgroundColor: 'rgba(128,128,128,0.18)',
        },
        lineWide: {
            marginTop: rpx(8),
            height: rpx(10),
            width: '80%',
            borderRadius: rpx(5),
            backgroundColor: 'rgba(128,128,128,0.18)',
        },
        lineNarrow: {
            marginTop: rpx(6),
            height: rpx(8),
            width: '50%',
            borderRadius: rpx(4),
            backgroundColor: 'rgba(128,128,128,0.12)',
        },
    }),
);
