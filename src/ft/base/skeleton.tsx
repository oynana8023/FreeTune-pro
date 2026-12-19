import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { memo, useEffect, useRef } from 'react';
import {
    AccessibilityInfo,
    Animated,
    StyleSheet,
    View,
    ViewStyle,
} from 'react-native';

interface IProps {
    /** 宽度，默认撑满父容器 */
    width?: number | string;
    /** 高度 */
    height?: number | string;
    /** 圆角，默认 12rpx，落在圆角网格上 */
    radius?: number;
    /** 自定义底色；默认取 palette.divider。落在天空/渐变等彩色底上时需要显式传浅色 */
    color?: string;
    style?: ViewStyle;
}

/**
 * 骨架屏基础块。
 *
 * 为什么不用第三方 shimmer：暖阳主题需要跟随 palette 取色（浅色是暖棕
 * 分隔线、深色是低透明白），写死灰白的库会破坏色板；这里只用 Opacity
 * 脉动（0.35 ↔ 0.9，900ms），代价是一个 Animated.Value，比 LinearGradient
 * 遮罩轻得多，且 useNativeDriver 走 UI 线程，滚动列表不掉帧。
 */
function SkeletonInner({
    width = '100%',
    height = rpx(28),
    radius = rpx(12),
    color,
    style,
}: IProps) {
    const palette = useConceptPalette();
    const pulse = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        let cancelled = false;
        let loop: Animated.CompositeAnimation | null = null;
        const start = () => {
            if (cancelled || loop) {
                return;
            }
            loop = Animated.loop(
                Animated.sequence([
                    Animated.timing(pulse, {
                        toValue: 1,
                        duration: 900,
                        useNativeDriver: true,
                    }),
                    Animated.timing(pulse, {
                        toValue: 0,
                        duration: 900,
                        useNativeDriver: true,
                    }),
                ]),
            );
            loop.start();
        };
        // 尊重「移除动画」：开启时骨架保持静态块，不脉动
        AccessibilityInfo.isReduceMotionEnabled()
            .then(reduced => {
                if (!reduced) {
                    start();
                }
            })
            .catch(start);
        return () => {
            cancelled = true;
            loop?.stop();
        };
    }, [pulse]);

    const opacity = pulse.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.9],
    });

    return (
        <Animated.View
            style={[
                {
                    width: width as any,
                    height,
                    borderRadius: radius,
                    backgroundColor: color ?? palette.skeleton,
                    opacity,
                },
                style,
            ]}
        />
    );
}

const Skeleton = memo(SkeletonInner);

export default Skeleton;

/**
 * 榜单/列表的一行占位：左侧方形封面 + 右侧两行文字条。
 * 与 FeaturedSongRow 的视觉节奏对齐（封面 rpx(96)、行高 rpx(120)）。
 */
export const SkeletonSongRow = memo(function SkeletonSongRowInner() {
    return (
        <View style={rowStyles.row}>
            <Skeleton width={rpx(96)} height={rpx(96)} radius={rpx(16)} />
            <View style={rowStyles.textGroup}>
                <Skeleton width="62%" height={rpx(24)} radius={rpx(8)} />
                <Skeleton
                    width="38%"
                    height={rpx(20)}
                    radius={rpx(8)}
                    style={rowStyles.subLine}
                />
            </View>
        </View>
    );
});

const rowStyles = responsiveStyles(() =>
    StyleSheet.create({
        row: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: rpx(12),
        },
        textGroup: {
            flex: 1,
            marginLeft: rpx(20),
        },
        subLine: {
            marginTop: rpx(12),
        },
    }),
);

/**
 * 歌单详情首屏骨架：头部（封面 + 标题 + 元信息 + 两个操作按钮）+ 若干歌曲行。
 * 尺寸对齐 Header 的 row 变体，避免数据到达时整页跳动。
 */
export const SkeletonMusicSheet = memo(function SkeletonMusicSheetInner({
    rows = 8,
}: {
    rows?: number;
}) {
    return (
        <View style={sheetStyles.wrapper}>
            <View style={sheetStyles.header}>
                <Skeleton width={rpx(180)} height={rpx(180)} radius={rpx(24)} />
                <View style={sheetStyles.headerText}>
                    <Skeleton width="78%" height={rpx(34)} radius={rpx(10)} />
                    <Skeleton
                        width="46%"
                        height={rpx(22)}
                        radius={rpx(8)}
                        style={sheetStyles.headerMeta}
                    />
                    <View style={sheetStyles.headerActions}>
                        <Skeleton
                            width={rpx(160)}
                            height={rpx(60)}
                            radius={rpx(999)}
                        />
                        <Skeleton
                            width={rpx(120)}
                            height={rpx(60)}
                            radius={rpx(999)}
                            style={sheetStyles.headerActionGap}
                        />
                    </View>
                </View>
            </View>
            <View style={sheetStyles.list}>
                {Array.from({ length: rows }, (_, i) => (
                    <SkeletonSongRow key={i} />
                ))}
            </View>
        </View>
    );
});

const sheetStyles = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            flex: 1,
            paddingHorizontal: rpx(32),
            paddingTop: rpx(24),
        },
        header: {
            flexDirection: 'row',
            marginBottom: rpx(28),
        },
        headerText: {
            flex: 1,
            marginLeft: rpx(28),
            justifyContent: 'center',
        },
        headerMeta: {
            marginTop: rpx(14),
        },
        headerActions: {
            flexDirection: 'row',
            marginTop: rpx(24),
        },
        headerActionGap: {
            marginLeft: rpx(16),
        },
        list: {
            flex: 1,
        },
    }),
);
