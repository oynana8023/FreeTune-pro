import Image from '@ft/base/image';
import LinearGradient from '@ft/base/linearGradient';
import { ImgAsset } from '@ft/tokens/assetsConst';
import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
    SharedValue,
    useAnimatedStyle,
} from 'react-native-reanimated';

interface ICoverCardProps {
    /** 封面地址，空时用占位图 */
    artwork?: string;
    /** @deprecated 用 artwork */
    uri?: string;
    index: number;
    /** 滚动偏移（像素），整卡动画唯一的输入 */
    scrollX: SharedValue<number>;
    stride: number;
    size: number;
    angle: number;
    axis: 'vertical' | 'horizontal';
    backdrop: string;
    scaleFalloff: number;
    opacityFalloff: number;
    reflectionHeight: number;
    reflectionOpacity: number;
    onPress?: () => void;
}

/**
 * 单张封面：3D 变换、缩放、透明度、镜像倒影。
 *
 * 全部计算都在 UI 线程（useAnimatedStyle 直接读 scrollX），
 * 队列几百首时 JS 侧任何一次 setState 都不会传导到旋转动画上。
 * 卡片与倒影共用同一个动画容器，上下翻时两者一体转动，倒影不会脱节。
 */
function CoverCardInner(props: ICoverCardProps) {
    const {
        artwork,
        uri,
        index,
        scrollX,
        stride,
        size,
        angle,
        axis,
        scaleFalloff,
        opacityFalloff,
        reflectionHeight,
        reflectionOpacity,
        onPress,
    } = props;

    const animatedStyle = useAnimatedStyle(() => {
        // 0 = 正中，±1 = 隔壁；再远的卡按 1 收敛，避免远端卡片翻过去
        const offset = (index * stride - scrollX.value) / stride;
        const clamped = Math.min(Math.abs(offset), 1);
        const rotation =
            axis === 'horizontal'
                ? // 右侧卡片外沿往后倒
                  { rotateY: `${offset * angle}deg` }
                : // 下方卡片下沿往后倒
                  { rotateX: `${-offset * angle}deg` };
        return {
            // perspective 必须排在旋转之前，写在后面等于没有透视
            transform: [
                { perspective: size * 2.6 },
                rotation,
                { scale: 1 - clamped * scaleFalloff },
            ],
            opacity: 1 - clamped * opacityFalloff,
        };
    });

    return (
        <Pressable hitSlop={8} onPress={onPress} style={{ width: size }}>
            <Animated.View style={[styles.group, animatedStyle]}>
                <View style={[styles.card, { height: size }]}>
                    <Image
                        style={styles.cover}
                        uri={artwork || uri}
                        emptySrc={ImgAsset.albumDefault}
                        resizeMode="cover"
                    />
                    <View style={styles.ring} pointerEvents="none" />
                </View>
                {reflectionHeight > 0 ? (
                    <View
                        pointerEvents="none"
                        style={[
                            styles.reflection,
                            {
                                height: reflectionHeight,
                                opacity: reflectionOpacity,
                            },
                        ]}
                    >
                        <Image
                            style={[
                                styles.reflectionImg,
                                {
                                    width: size,
                                    height: size,
                                    top: -size + reflectionHeight,
                                },
                            ]}
                            uri={artwork || uri}
                            emptySrc={ImgAsset.albumDefault}
                            resizeMode="cover"
                        />
                        {/* 渐变压暗：终点色必须与列表底色一致，否则下沿会露色带 */}
                        <LinearGradient
                            colors={['transparent', props.backdrop]}
                            locations={[0, 1]}
                            style={StyleSheet.absoluteFill}
                        />
                    </View>
                ) : null}
            </Animated.View>
        </Pressable>
    );
}

/**
 * memo 只比影响画面的字段：漏掉 axis 会导致转屏后旋转轴不切换。
 */
const CoverCard = memo(
    CoverCardInner,
    (prev, next) =>
        prev.index === next.index &&
        prev.artwork === next.artwork &&
        prev.uri === next.uri &&
        prev.stride === next.stride &&
        prev.size === next.size &&
        prev.angle === next.angle &&
        prev.axis === next.axis &&
        prev.backdrop === next.backdrop &&
        prev.scaleFalloff === next.scaleFalloff &&
        prev.opacityFalloff === next.opacityFalloff &&
        prev.reflectionHeight === next.reflectionHeight &&
        prev.reflectionOpacity === next.reflectionOpacity &&
        prev.onPress === next.onPress,
);

export default CoverCard;

const styles = StyleSheet.create({
    // 卡片与倒影作为整体做 3D 变换，阴影压在整组下方，旋转时不会糊到邻卡
    group: {
        width: '100%',
        shadowColor: '#000',
        shadowOpacity: 0.35,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 8,
    },
    card: {
        width: '100%',
        borderRadius: 8,
        overflow: 'hidden',
    },
    cover: {
        width: '100%',
        height: '100%',
    },
    // 一条极淡的内描边，纯黑底上让封面边界有实体感
    ring: {
        ...StyleSheet.absoluteFill,
        borderRadius: 8,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: 'rgba(255,255,255,0.12)',
    },
    reflection: {
        width: '100%',
        marginTop: 0,
        borderRadius: 8,
        overflow: 'hidden',
    },
    reflectionImg: {
        position: 'absolute',
        transform: [{ scaleY: -1 }],
    },
});
