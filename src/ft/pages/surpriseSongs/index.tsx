import AppBar from '@ft/base/appBar';
import Text from '@ft/base/appText';
import ConceptBackground from '@ft/base/conceptBackground';
import Icon from '@ft/base/icon';
import ListEmpty from '@ft/base/listEmpty';
import Loading from '@ft/base/loading';
import StatusBar from '@ft/base/statusBar';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import MusicBar from '@ft/components/musicBar';
import { useI18N } from '@ft/i18n';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import { useDiscoverDataVersion } from '@ft/utils/discoverPrefetch';
import { errorLog } from '@ft/utils/log';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import {
    fetchSurpriseSongs,
    getBannerSongsSync,
    refreshSurpriseSongs,
} from '@ft/utils/surpriseSongs';
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import PluginManager from '@/compat/pluginManager';
import TrackPlayer from '@/compat/trackPlayer';

/**
 * 每日惊喜：从所有排行榜随机抽取的 30 首歌。
 *
 * 随机才有惊喜——每次「换一批」重新抽；点单曲即从该曲开始播放整份列表。
 * Banner 顶部的 3 首推荐歌与本页共用同一份持久化缓存，
 * 从 Banner 点进来不会「货不对板」，且冷启动秒出。
 */
export default function SurpriseSongs() {
    const { t } = useI18N();
    const palette = useConceptPalette();

    // 首屏直接读持久化缓存（最多 30 首），进入页面秒出
    const [songs, setSongs] = useState<IMusic.IMusicItem[] | null>(() =>
        getBannerSongsSync(30),
    );
    const [noPlugin, setNoPlugin] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    /** 本轮拉取是否失败：失败进错误态并给重试，与免费听/歌手/MV 列表口径一致 */
    const [error, setError] = useState(false);
    const dataVersion = useDiscoverDataVersion();

    // 后台刷新落地后自动重读缓存更新列表（前台无需等待）
    useEffect(() => {
        if (dataVersion > 0) {
            const latest = getBannerSongsSync(30);
            if (latest?.length) {
                setSongs(latest);
                setError(false);
            }
        }
    }, [dataVersion]);

    // 首次进入：只从缓存读取，不洗牌、不重抽，保证与首页 Banner 看到的完全一致
    useEffect(() => {
        if (!PluginManager.getSortedPluginsWithAbility('getTopLists').length) {
            setNoPlugin(true);
            return;
        }
        const cached = getBannerSongsSync(30);
        if (cached?.length) {
            setSongs(cached);
            setError(false);
        } else {
            // 首次无缓存：拉一次（此时才走网络）
            fetchSurpriseSongs(30)
                .then(list => {
                    setSongs(list);
                    setError(false);
                })
                .catch(err => {
                    errorLog('惊喜歌曲首屏加载失败', String(err));
                    setSongs([]);
                    setError(true);
                });
        }
    }, []);

    // 用户主动「换一批」：才真正重新洗牌，新的一批经缓存同步给 Banner
    const refresh = useCallback(async () => {
        if (!PluginManager.getSortedPluginsWithAbility('getTopLists').length) {
            setNoPlugin(true);
            setSongs([]);
            return;
        }
        setNoPlugin(false);
        setRefreshing(true);
        try {
            const list = await refreshSurpriseSongs(30);
            if (list.length) {
                setSongs(list);
                setError(false);
            } else {
                // 空结果：保留当前列表；当前为空则进错误态供重试
                setError(true);
            }
        } catch {
            // 换一批失败时保留当前列表，不清空；当前为空则进错误态
            setError(true);
        } finally {
            setRefreshing(false);
        }
    }, []);

    const playAll = () => {
        const first = songs?.[0];
        if (first && songs?.length) {
            TrackPlayer.playWithReplacePlayList(first, songs);
        }
    };

    const renderSong = (item: IMusic.IMusicItem, index: number) => {
        const topThree = index < 3;
        return (
            <Pressable
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('surprise.a11ySong', {
                    title: item.title,
                    artist: item.artist ?? t('banner.unknownArtist'),
                })}
                onPress={() => {
                    if (songs?.length) {
                        TrackPlayer.playWithReplacePlayList(item, songs);
                    }
                }}
                style={({ pressed }) => [
                    styles.songRow,
                    {
                        backgroundColor: palette.surfaceFuse,
                        borderColor: palette.divider,
                        opacity: pressed ? 0.7 : 1,
                    },
                ]}
            >
                <Text
                    style={[
                        styles.songIndex,
                        {
                            color: topThree
                                ? palette.accent
                                : palette.textTertiary,
                        },
                    ]}
                >
                    {index + 1}
                </Text>
                <View style={styles.songInfo}>
                    <Text
                        numberOfLines={1}
                        style={[
                            styles.songTitle,
                            { color: topThree ? palette.accent : palette.text },
                        ]}
                    >
                        {item.title}
                    </Text>
                    <Text
                        numberOfLines={1}
                        style={[
                            styles.songArtist,
                            { color: palette.textTertiary },
                        ]}
                    >
                        {item.artist ?? t('banner.unknownArtist')}
                    </Text>
                </View>
                <Icon name="play" size={rpx(28)} color={palette.textTertiary} />
            </Pressable>
        );
    };

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar withStatusBar>{t('surprise.title')}</AppBar>
            <View style={styles.headerCard}>
                <Text
                    style={[styles.headerSub, { color: palette.textSecondary }]}
                >
                    {t('surprise.sub', { count: 30 })}
                </Text>
                <View style={styles.headerActions}>
                    <Pressable
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('surprise.playAll')}
                        onPress={playAll}
                        disabled={!songs?.length}
                        style={({ pressed }) => [
                            styles.btnPrimary,
                            {
                                backgroundColor: palette.accent,
                                opacity: !songs?.length || pressed ? 0.55 : 1,
                            },
                        ]}
                    >
                        <Icon
                            name="play"
                            size={rpx(26)}
                            color={palette.onAccent}
                        />
                        <Text
                            style={[
                                styles.btnPrimaryText,
                                { color: palette.onAccent },
                            ]}
                        >
                            {t('surprise.playAll')}
                        </Text>
                    </Pressable>
                    <Pressable
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('surprise.refresh')}
                        onPress={refresh}
                        disabled={refreshing || noPlugin}
                        style={({ pressed }) => [
                            styles.btnGhost,
                            {
                                borderColor: palette.divider,
                                opacity: refreshing || pressed ? 0.6 : 1,
                            },
                        ]}
                    >
                        <Icon
                            name="shuffle"
                            size={rpx(26)}
                            color={palette.accent}
                        />
                        <Text
                            style={[
                                styles.btnGhostText,
                                { color: palette.accent },
                            ]}
                        >
                            {t('surprise.refresh')}
                        </Text>
                    </Pressable>
                </View>
            </View>

            {songs === null ? (
                <Loading />
            ) : noPlugin ? (
                <Text
                    style={[styles.emptyTip, { color: palette.textTertiary }]}
                >
                    {t('surprise.noPlugin')}
                </Text>
            ) : error ? (
                <ListEmpty state={RequestStateCode.ERROR} onRetry={refresh} />
            ) : songs.length === 0 ? (
                <Text
                    style={[styles.emptyTip, { color: palette.textTertiary }]}
                >
                    {t('surprise.empty')}
                </Text>
            ) : (
                <FlatList
                    data={songs}
                    keyExtractor={(item, index) =>
                        `${index}-${item.platform}-${item.id}`
                    }
                    renderItem={({ item, index }) => renderSong(item, index)}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                />
            )}
            <View style={styles.bar}>
                <MusicBar />
            </View>
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        headerCard: {
            paddingHorizontal: rpx(32),
            paddingTop: rpx(16),
            paddingBottom: rpx(8),
        },
        headerSub: {
            fontSize: rpx(24),
        },
        headerActions: {
            flexDirection: 'row',
            marginTop: rpx(20),
        },
        btnPrimary: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: rpx(28),
            paddingVertical: rpx(14),
            borderRadius: rpx(30),
            marginRight: rpx(20),
        },
        btnPrimaryText: {
            fontSize: rpx(24),
            fontWeight: '700',
            marginLeft: rpx(8),
        },
        btnGhost: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: rpx(28),
            paddingVertical: rpx(14),
            borderRadius: rpx(30),
            borderWidth: StyleSheet.hairlineWidth,
        },
        btnGhostText: {
            fontSize: rpx(24),
            fontWeight: '700',
            marginLeft: rpx(8),
        },
        listContent: {
            paddingHorizontal: rpx(32),
            paddingBottom: rpx(32),
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        songRow: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: rpx(18),
            paddingHorizontal: rpx(24),
            borderRadius: rpx(24),
            borderWidth: StyleSheet.hairlineWidth,
            marginBottom: rpx(14),
        },
        songIndex: {
            width: rpx(56),
            fontSize: rpx(32),
            fontWeight: '800',
        },
        songInfo: {
            flex: 1,
            marginRight: rpx(16),
        },
        songTitle: {
            fontSize: rpx(28),
            fontWeight: '600',
        },
        songArtist: {
            fontSize: rpx(22),
            marginTop: rpx(4),
        },
        emptyTip: {
            fontSize: rpx(26),
            textAlign: 'center',
            marginTop: rpx(120),
            paddingHorizontal: rpx(48),
            lineHeight: rpx(40),
        },
        bar: {
            backgroundColor: 'transparent',
        },
    }),
);
