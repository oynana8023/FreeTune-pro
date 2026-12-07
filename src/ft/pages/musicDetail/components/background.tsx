import LinearGradient from "@ft/base/linearGradient";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import {
    Svg,
    Image as SvgImage,
    Defs,
    Filter,
    FeGaussianBlur,
} from "react-native-svg";

import { useCurrentMusic } from "@/compat/trackPlayer";

// RN 0.88 移除了 StyleSheet.absoluteFillObject，这里给等价常量
const ABSOLUTE_FILL = {
    position: "absolute" as const,
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
};

/**
 * 播放页 / 歌词页背景：当前歌曲封面的「强模糊」氛围背景
 *
 * 设计取舍（2026-12-02 修订）：
 * - 旧实现只是把封面放大 + 压低透明度 + 渐变蒙层，五官（眼睛/鼻子/嘴）仍清晰可见，
 *   真机观感「有点吓人」。本版改用 react-native-svg 的 FeGaussianBlur 做**真高斯模糊**，
 *   把人物五官彻底糊掉，只保留色彩氛围；不新增原生依赖（svg 已在依赖中）。
 * - viewBox 固定 100×100 + preserveAspectRatio=slice，图片放大到 124 并偏移居中；
 *   stdDeviation 用 viewBox 单位（7），跨屏幕按相对比例缩放，五官不可辨且不露边。
 * - 上层暖阳渐变蒙层：压掉残余轮廓与高饱和，保证前景歌词/控件可读、主题统一。
 * - 无封面 / 加载中：底部主题渐变打底，仍是完整暖阳背景。
 */
export default function Background() {
    const palette = useConceptPalette();
    const musicItem = useCurrentMusic();

    const artwork = useMemo(
        () =>
            typeof musicItem?.artwork === "string" && musicItem.artwork.length
                ? musicItem.artwork
                : undefined,
        [musicItem?.artwork],
    );

    const veilColors = palette.gradient;
    const veilLocations = [0, 0.5, 1];

    return (
        <View style={ABSOLUTE_FILL}>
            {/* 1. 暖阳渐变打底（无封面时就是完整主题背景） */}
            <LinearGradient
                style={ABSOLUTE_FILL}
                colors={veilColors}
                locations={veilLocations}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
            />

            {/* 2. 当前封面：真·高斯模糊，放大铺满，只留色彩氛围 */}
            {artwork ? (
                <View style={styles.artworkWrap} pointerEvents="none">
                    <Svg
                        width="100%"
                        height="100%"
                        viewBox="0 0 100 100"
                        preserveAspectRatio="xMidYMid slice">
                        <Defs>
                            <Filter
                                id="coverBlur"
                                x="-25%"
                                y="-25%"
                                width="150%"
                                height="150%"
                                filterUnits="objectBoundingBox">
                                <FeGaussianBlur
                                    in="SourceGraphic"
                                    stdDeviation={7}
                                />
                            </Filter>
                        </Defs>
                        <SvgImage
                            href={{ uri: artwork }}
                            x="-12"
                            y="-12"
                            width="124"
                            height="124"
                            preserveAspectRatio="xMidYMid slice"
                            filter="url(#coverBlur)"
                        />
                    </Svg>
                </View>
            ) : null}

            {/* 3. 玻璃雾面蒙层：进一步压掉残余轮廓，保证文字可读、主题统一 */}
            <LinearGradient
                style={ABSOLUTE_FILL}
                colors={[
                    veilColors[0] + "C0",
                    veilColors[1] + "90",
                    veilColors[2] + "D0",
                ]}
                locations={[0, 0.5, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                pointerEvents="none"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    // 容器裁剪 + 低透明度：模糊后的封面只作氛围点缀，不与歌词争注意力
    artworkWrap: {
        ...ABSOLUTE_FILL,
        overflow: "hidden",
        opacity: 0.55,
    },
});
