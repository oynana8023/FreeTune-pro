
import Icon from "@ft/base/icon";
import StatusBar from "@ft/base/statusBar";
import { useFoldableLayout } from "@ft/hooks/useOrientation";
import Background from "@ft/pages/musicDetail/components/background";
import Lyric from "@ft/pages/musicDetail/components/content/lyric";
import PlayerHeader from "@ft/pages/musicDetail/components/shell/PlayerHeader";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import rpx from "@ft/utils/rpx";
import { useNavigation } from "@react-navigation/native";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";


/**
 * 独立歌词页 —— 竖屏 / 横屏两套完全独立的 UI，互不复用布局。
 *
 * 竖屏（compact）：顶栏（返回 + 歌名 + 右上封面）+ 逐行高亮歌词。
 *   歌词页不显示进度条、播放控制与底部功能行，这些属于播放页；
 *   歌词下方的操作行（收藏/字号/偏移/搜索/翻译/更多）由 Lyric 自身提供。
 *
 * 横屏 / 平板（dualPane）：极简舞台——只有中间滚动歌词，无顶栏 / 底栏 /
 *   操作栏 / 封面，点击歌词返回播放页。仅歌词行宽适度收拢居中。
 *
 * 两者只共用「功能逻辑」：同一套歌词状态、播放控制与返回行为。
 */
export default function LyricDetail() {
    const fold = useFoldableLayout();
    return fold === "compact" ? <PortraitLyricPage /> : <WideLyricPage />;
}

/** 竖屏歌词页：顶栏 + 歌词（无进度条 / 播放控制 / 底部功能行） */
function PortraitLyricPage() {
    const navigation = useNavigation();
    return (
        <>
            <Background />
            <SafeAreaView style={globalStyle.fwflex1}>
                <StatusBar backgroundColor="transparent" />
                <PlayerHeader onCoverPress={() => navigation.goBack()} />
                <View style={styles.stage}>
                    <Lyric onTurnPageClick={() => navigation.goBack()} />
                </View>
            </SafeAreaView>
        </>
    );
}

/** 横屏歌词页：极简纯歌词舞台（左上角留一个弱化返回键，避免「看起来卡死」） */
function WideLyricPage() {
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const palette = useConceptPalette();
    return (
        <>
            <Background />
            <SafeAreaView style={globalStyle.fwflex1}>
                <StatusBar backgroundColor="transparent" />
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="返回"
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    onPress={() => navigation.goBack()}
                    style={({ pressed }) => [
                        styles.wideBack,
                        {
                            top: insets.top + rpx(8),
                            left: insets.left + rpx(8),
                            borderColor: palette.divider,
                            backgroundColor: palette.surface,
                            opacity: pressed ? 0.5 : 0.55,
                        },
                    ]}>
                    <Icon
                        name="arrow-left"
                        size={rpx(36)}
                        color={palette.textSecondary}
                    />
                </Pressable>
                <View style={styles.stage}>
                    <Lyric
                        hideOperations
                        blankRatio={0.3}
                        wideMaxWidth={MAX_CONTENT_WIDTH}
                        onTurnPageClick={() => navigation.goBack()}
                    />
                </View>
            </SafeAreaView>
        </>
    );
}

const styles = StyleSheet.create({
    wideBack: {
        position: "absolute",
        zIndex: 10,
        width: rpx(64),
        height: rpx(64),
        borderRadius: rpx(32),
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: "center",
        justifyContent: "center",
    },
    stage: {
        flex: 1,
        width: "100%",
    },
});
