import { showPanel } from "@ft/components/panels/usePanel";
import useEffectiveArtwork from "@ft/hooks/useEffectiveArtwork";
import { getWindowSize } from "@ft/utils/rpx";
import { musicIsPaused } from "@ft/utils/trackUtils";
import React from "react";
import { StyleSheet, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import { useCurrentMusic, useMusicState } from "@/compat/trackPlayer";


import Vinyl from "../content/albumCover/vinyl";

interface IProps {
    /** 点封面：单栏进歌词页，双栏由上层决定 */
    onPress?: () => void;
    /** 精确指定直径（横屏双栏时由上层按左栏宽度算），不传则按屏短边 0.58 */
    diameter?: number;
}

/**
 * 播放页主视觉：旋转的圆形封面（暖阳主题）
 *
 * 直径直接用屏幕短边算固定值，不再依赖 onLayout 测容器（某些布局下会测到 0，
 * 导致封面完全不显示）。点击进歌词页，长按看大图。
 */
export default function RoundCover(props: IProps) {
    const { onPress, diameter } = props;
    const musicItem = useCurrentMusic();
    const musicState = useMusicState();

    const { width, height } = getWindowSize();
    // 横屏双栏由上层传入精确直径（按左栏宽度算），单栏维持屏短边 0.58
    const discSize = diameter ?? Math.min(width, height) * 0.58;
    const paused = musicIsPaused(musicState);

    const artwork = useEffectiveArtwork();

    const tap = Gesture.Tap().onStart(() => onPress?.()).runOnJS(true);
    const longPress = Gesture.LongPress()
        .onStart(() => {
            if (artwork) {
                showPanel("ImageViewer", { url: artwork });
            }
        })
        .runOnJS(true);

    return (
        <View style={styles.container}>
            <GestureDetector gesture={Gesture.Race(tap, longPress)}>
                <Vinyl
                    size={discSize}
                    artwork={artwork}
                    spinning={!paused}
                    resetKey={musicItem?.id}
                />
            </GestureDetector>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
    },
});
