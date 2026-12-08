import Text from "@ft/base/appText";
import Slider from "@ft/base/slider";
import usePlayerForeground from "@ft/pages/musicDetail/hooks/usePlayerForeground";
import { fontSizeConst } from "@ft/tokens/uiConst";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import timeformat from "@ft/utils/timeformat";
import React, { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import TrackPlayer, { useProgress } from "@/compat/trackPlayer";


interface ITimeLabelProps {
    time: number;
    color?: string;
}

function TimeLabel(props: ITimeLabelProps) {
    return (
        <Text style={[style.text, { color: props.color }]}>
            {timeformat(Math.max(props.time, 0))}
        </Text>
    );
}

export default function SeekBar({ compact = false }: { compact?: boolean }) {
    // 上游 useProgress 无参（内部按固定频率推送），旧调用处的采样间隔参数不再需要
    const progress = useProgress();
    const fg = usePlayerForeground();
    const [tmpProgress, setTmpProgress] = useState<number | null>(null);
    const slidingRef = useRef(false);

    return (
        <View style={[style.wrapper, compact && style.wrapperCompact]}>
            <TimeLabel time={tmpProgress ?? progress.position} color={fg.secondary} />
            <Slider
                style={[style.slider, compact && style.sliderCompact]}
                minimumTrackTintColor={fg.accent}
                maximumTrackTintColor={fg.dim}
                thumbTintColor={fg.primary}
                minimumValue={0}
                maximumValue={progress.duration}
                onSlidingStart={() => {
                    slidingRef.current = true;
                }}
                onValueChange={val => {
                    if (slidingRef.current) {
                        setTmpProgress(val);
                    }
                }}
                onSlidingComplete={val => {
                    slidingRef.current = false;
                    setTmpProgress(null);
                    if (val >= progress.duration - 2) {
                        val = progress.duration - 2;
                    }
                    TrackPlayer.seekTo(val);
                }}
                value={progress.position}
            />
            <TimeLabel time={progress.duration} color={fg.secondary} />
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        height: rpx(40),
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "row",
    },
    slider: {
        // 用弹性宽度替代固定 73%：单栏时更舒展，
        // 双栏（折叠内屏/分屏）半屏宽下也不会被时间标签顶满
        flex: 1,
        height: rpx(40),
        marginHorizontal: rpx(8),
    },
    text: {
        fontSize: fontSizeConst.description,
        includeFontPadding: false,
    },
    wrapperCompact: {
        height: 26,
    },
    sliderCompact: {
        height: 26,
    },
    }),
);
