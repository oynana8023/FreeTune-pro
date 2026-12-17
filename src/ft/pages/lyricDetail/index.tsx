import Text from '@ft/base/appText';
import Icon from '@ft/base/icon';
import StatusBar from '@ft/base/statusBar';
import { useCurrentLyricItem } from '@ft/core/lyricManager';
import { useFoldableLayout } from '@ft/hooks/useOrientation';
import Background from '@ft/pages/musicDetail/components/background';
import Lyric from '@ft/pages/musicDetail/components/content/lyric';
import PlayerHeader from '@ft/pages/musicDetail/components/shell/PlayerHeader';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx from '@ft/utils/rpx';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import {
    SafeAreaView,
    useSafeAreaInsets,
} from 'react-native-safe-area-context';

import { useCurrentMusic } from '@/compat/trackPlayer';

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
    return fold === 'compact' ? <PortraitLyricPage /> : <WideLyricPage />;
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

/**
 * 横屏歌词页：沉浸式纯歌词舞台。
 *
 * 对标主流播放器的「横屏歌词」形态：
 * - 隐藏系统状态栏，画面顶到屏幕上沿，只有歌词和模糊封面氛围；
 * - 歌词字号放大到播放页的 1.35 倍，非当前行压到 0.35 透明度，
 *   当前行是整个画面唯一焦点；
 * - 返回键 3.5 秒后自动淡到几乎隐形（沉浸优先），点歌词本身即刻回播放页；
 * - 歌曲还没开口唱时（当前行还没命中），中间显示歌名 + 歌手大字，
 *   替代一片空歌词，避免「进来先看到空白」。
 */
function WideLyricPage() {
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const palette = useConceptPalette();
    const musicItem = useCurrentMusic();
    const currentItem = useCurrentLyricItem();
    const [chromeVisible, setChromeVisible] = useState(true);
    const fade = useRef(new Animated.Value(1)).current;

    useEffect(() => {
        // 进页面先给 3.5 秒可点窗口，之后淡到 0.18（仍在原位，点得到）
        const timer = setTimeout(() => {
            setChromeVisible(false);
            Animated.timing(fade, {
                toValue: 0.18,
                duration: 600,
                useNativeDriver: true,
            }).start();
        }, 3500);
        return () => clearTimeout(timer);
    }, [fade]);

    const title = typeof musicItem?.title === 'string' ? musicItem.title : '';
    const artist =
        typeof musicItem?.artist === 'string' ? musicItem.artist : '';

    // 还没唱到第一句：中间放歌名/歌手大字，别让舞台空着
    const introVisible = !currentItem || currentItem.index < 0;

    return (
        <>
            <Background />
            <SafeAreaView style={globalStyle.fwflex1}>
                <StatusBar hidden />
                <Animated.View
                    style={[
                        styles.wideBackWrap,
                        {
                            top: insets.top + rpx(8),
                            left: insets.left + rpx(8),
                        },
                        { opacity: fade },
                    ]}
                    pointerEvents={chromeVisible ? 'auto' : 'box-none'}
                >
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="返回"
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        onPress={() => navigation.goBack()}
                        style={({ pressed }) => [
                            styles.wideBack,
                            {
                                borderColor: palette.divider,
                                backgroundColor: palette.surface,
                                opacity: pressed ? 0.5 : 0.55,
                            },
                        ]}
                    >
                        <Icon
                            name="arrow-left"
                            size={rpx(36)}
                            color={palette.textSecondary}
                        />
                    </Pressable>
                </Animated.View>

                <View style={styles.stage}>
                    <Lyric
                        hideOperations
                        blankRatio={0.3}
                        wideMaxWidth={MAX_CONTENT_WIDTH}
                        // 沉浸态：字号 1.35 倍、非当前行压到 0.35
                        fontScale={1.35}
                        dimOpacity={0.35}
                        onTurnPageClick={() => navigation.goBack()}
                    />
                </View>

                {introVisible && title ? (
                    <View style={styles.introCard} pointerEvents="none">
                        <Text
                            numberOfLines={2}
                            style={[styles.introTitle, { color: palette.text }]}
                        >
                            {title}
                        </Text>
                        {artist ? (
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.introArtist,
                                    { color: palette.textSecondary },
                                ]}
                            >
                                {artist}
                            </Text>
                        ) : null}
                    </View>
                ) : null}
            </SafeAreaView>
        </>
    );
}

const styles = StyleSheet.create({
    wideBackWrap: {
        position: 'absolute',
        zIndex: 10,
    },
    wideBack: {
        zIndex: 10,
        width: rpx(64),
        height: rpx(64),
        borderRadius: rpx(32),
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stage: {
        flex: 1,
        width: '100%',
    },
    // 未开口前的「静止帧」：歌名大字 + 歌手小字，居中压在歌词区上
    introCard: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: rpx(80),
    },
    introTitle: {
        fontSize: rpx(64),
        fontWeight: '600',
        textAlign: 'center',
        letterSpacing: 0.5,
    },
    introArtist: {
        fontSize: rpx(30),
        marginTop: rpx(16),
        textAlign: 'center',
        opacity: 0.75,
    },
});
