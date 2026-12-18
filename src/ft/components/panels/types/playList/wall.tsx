import Text from '@ft/base/appText';
import IconButton from '@ft/base/iconButton';
import CoverFlowPlaylist from '@ft/components/coverFlow';
import PanelFullscreen from '@ft/components/panels/base/panelFullscreen';
import { hidePanel } from '@ft/components/panels/usePanel';
import { useI18N } from '@ft/i18n';
import repeatModeConst from '@ft/tokens/repeatModeConst';
import delay from '@ft/utils/delay';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import TrackPlayer, {
    useCurrentMusic,
    usePlayList,
    useRepeatMode,
} from '@/compat/trackPlayer';

/** 唱片墙统一底色：必须和 CoverCard 的倒影渐隐终点色一致，否则下沿会露色带 */
const WALL_BACKDROP = '#0B0B0C';
const WALL_TEXT = '#F4EDE4';
const WALL_SUBTEXT = 'rgba(244,237,228,0.62)';

/**
 * 播放列表面板外壳：纯黑底 + 安全区 + 头部三个动作（循环 / 清空 / 收起）。
 * 尺寸推导全交给 CoverFlowPlaylist，这里不写任何一个封面尺寸。
 */
export default function Wall() {
    const insets = useSafeAreaInsets();
    const repeatMode = useRepeatMode();
    const playList = usePlayList();
    const currentMusic = useCurrentMusic();
    const { t } = useI18N();

    return (
        <PanelFullscreen containerStyle={styles.container}>
            <View
                style={[
                    styles.root,
                    {
                        paddingTop: insets.top + 10,
                        paddingBottom: Math.max(insets.bottom, 10),
                    },
                ]}
            >
                <View style={styles.header}>
                    <View style={styles.titleGroup}>
                        <Text style={[styles.title, { color: WALL_TEXT }]}>
                            {t('panel.playList.title')}
                        </Text>
                        <Text
                            style={[styles.subtitle, { color: WALL_SUBTEXT }]}
                        >
                            {t('playList.headerTitle', {
                                count: playList.length,
                            })}
                        </Text>
                    </View>
                    <View style={styles.actions}>
                        <IconButton
                            name={repeatModeConst[repeatMode].icon}
                            sizeType="light"
                            color={WALL_TEXT}
                            accessibilityLabel="切换播放模式"
                            onPress={() => {
                                setTimeout(async () => {
                                    await delay(20, false);
                                    await TrackPlayer.toggleRepeatMode();
                                });
                            }}
                        />
                        <IconButton
                            name="trash-outline"
                            sizeType="light"
                            color={WALL_TEXT}
                            accessibilityLabel="清空播放列表"
                            onPress={() => TrackPlayer.clearPlayList()}
                        />
                        <IconButton
                            name="x-mark"
                            sizeType="light"
                            color={WALL_TEXT}
                            accessibilityLabel="收起播放列表"
                            onPress={() => hidePanel()}
                        />
                    </View>
                </View>

                <CoverFlowPlaylist
                    data={playList}
                    currentItem={currentMusic}
                    backdrop={WALL_BACKDROP}
                    onItemPress={item => {
                        TrackPlayer.play(item);
                    }}
                />
            </View>
        </PanelFullscreen>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: WALL_BACKDROP,
    },
    root: {
        flex: 1,
        backgroundColor: WALL_BACKDROP,
        paddingHorizontal: 16,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 6,
    },
    titleGroup: {
        flex: 1,
    },
    title: {
        fontSize: 22,
        fontWeight: '600',
        includeFontPadding: false,
    },
    subtitle: {
        fontSize: 13,
        marginTop: 2,
        includeFontPadding: false,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        columnGap: 12,
    },
});
