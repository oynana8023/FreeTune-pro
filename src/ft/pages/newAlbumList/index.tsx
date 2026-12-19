/**
 * 新碟速递列表页
 *
 * 首页横向卡片区「全部」的目标页。数据取法统一在 `@ft/core/newReleases`，
 * 与首页那块共用同一份逻辑，避免两处各写一遍取数 + 各自漏 platform。
 * 之前「全部」错链到排行榜页（点进去是榜单，与新碟无关）。
 */
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import Empty from '@ft/base/empty';
import FastImage from '@ft/base/fastImage';
import Icon from '@ft/base/icon';
import Loading from '@ft/base/loading';
import StatusBar from '@ft/base/statusBar';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import MusicBar from '@ft/components/musicBar';
import { loadNewReleases, toAlbumDetailItem } from '@ft/core/newReleases';
import {
    probeFailure,
    recordProbe,
    subscribeProbe,
} from '@ft/core/sourceAvailability';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import PluginManager from '@/compat/pluginManager';

/** 新碟页的两个来源：默认网易云，可切 QQ 音乐 */
type AlbumSource = 'netease' | 'qq';

export default function NewAlbumList() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const breakpoint = useBreakpoint();
    const [albums, setAlbums] = useState<IMusic.IMusicSheetItemBase[]>([]);
    /** 出数据的插件标识：专辑页靠它反查插件 */
    const [albumPlatform, setAlbumPlatform] = useState<string>('');
    const [source, setSource] = useState<AlbumSource>('netease');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [failedSource, setFailedSource] = useState<Record<string, boolean>>(
        {},
    );
    // 探测结论在别的页面被刷新时，这里的「暂不可用」也要跟着变
    const [, setProbeTick] = useState(0);

    useEffect(() => subscribeProbe(() => setProbeTick(n => n + 1)), []);

    const reload = useCallback(async () => {
        if (source === 'netease') {
            return loadNewReleases();
        }
        const plugins =
            PluginManager.getSortedPluginsWithAbility('getPlaylistInfo');
        for (const plugin of plugins) {
            try {
                const res = await plugin.methods?.getPlaylistInfo?.(
                    {
                        id: 'qq:newalbum',
                        rawId: 'qq:newalbum',
                        platform: 'qq',
                        source: 'qq',
                        title: 'QQ音乐新碟',
                    } as unknown as IMusic.IMusicSheetItemBase,
                    1,
                );
                const items = (res?.musicList ?? []).filter(it => it?.id);
                if (items.length) {
                    return {
                        items,
                        platform: String(plugin.platform ?? ''),
                    };
                }
            } catch {
                // 换下一个插件
            }
        }
        return { items: [], platform: '' };
    }, [source]);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        setError(false);
        reload()
            .then(({ items, platform }) => {
                if (!alive) return;
                // 空列表不是成功：记成「试过但没数据」，入口才不会假装能用
                recordProbe(source, 'album', {
                    ok: items.length > 0,
                    count: items.length,
                });
                setFailedSource(prev => {
                    const next = { ...prev };
                    if (items.length) delete next[source];
                    else next[source] = true;
                    return next;
                });
                setAlbums(items);
                setAlbumPlatform(platform);
            })
            .catch(() => {
                if (!alive) return;
                recordProbe(source, 'album', { ok: false });
                setFailedSource(prev => ({ ...prev, [source]: true }));
                setError(true);
                setAlbums([]);
                setAlbumPlatform('');
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [reload, source]);

    const columns =
        breakpoint === 'expanded' ? 4 : breakpoint === 'medium' ? 3 : 2;

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{t('home.albumTitle')}</AppBar>
            <View style={styles.tabs}>
                {(
                    [
                        ['netease', '网易云'],
                        ['qq', 'QQ音乐'],
                    ] as [AlbumSource, string][]
                ).map(([key, label]) => {
                    const active = source === key;
                    // 刚试过没数据 / 报错：入口直接写清楚，不让用户点进去才发现空
                    const hit = probeFailure(key, 'album');
                    const note = failedSource[key]
                        ? t('newAlbum.sourceError')
                        : hit
                        ? t('newAlbum.sourceEmpty')
                        : null;
                    return (
                        <Pressable
                            hitSlop={8}
                            key={key}
                            onPress={() => setSource(key)}
                            style={[
                                styles.tab,
                                {
                                    backgroundColor: active
                                        ? palette.accentSoft
                                        : 'transparent',
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.tabText,
                                    {
                                        color: active
                                            ? palette.accent
                                            : palette.textSecondary,
                                    },
                                ]}
                            >
                                {label}
                            </Text>
                            {note ? (
                                <Text
                                    style={[
                                        styles.tabNote,
                                        { color: palette.warn },
                                    ]}
                                >
                                    {note}
                                </Text>
                            ) : null}
                        </Pressable>
                    );
                })}
            </View>
            {loading ? (
                <Loading />
            ) : error ? (
                <View style={styles.errorWrap}>
                    <Icon
                        name="exclamation-circle"
                        size={rpx(72)}
                        color={palette.warn}
                    />
                    <Text style={[styles.errorTitle, { color: palette.text }]}>
                        {t('common.error')}
                    </Text>
                    <Text
                        style={[
                            styles.errorHint,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {t('empty.hint.source')}
                    </Text>
                    <Pressable
                        accessibilityRole="button"
                        onPress={reload}
                        style={[
                            styles.retryBtn,
                            { backgroundColor: palette.accentSoft },
                        ]}
                    >
                        <Text style={{ color: palette.text }}>
                            {t('common.clickToRetry')}
                        </Text>
                    </Pressable>
                </View>
            ) : (
                <FlashList
                    data={albums}
                    numColumns={columns}
                    extraData={albums}
                    keyExtractor={(item, index) =>
                        `${item.platform ?? ''}-${item.id ?? index}`
                    }
                    ListEmptyComponent={<Empty content={t('newAlbum.empty')} />}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => (
                        <Pressable
                            hitSlop={8}
                            style={styles.cell}
                            onPress={() =>
                                navigate(ROUTE_PATH.ALBUM_DETAIL, {
                                    albumItem: toAlbumDetailItem(
                                        item,
                                        albumPlatform || item.platform,
                                    ) as unknown as IAlbum.IAlbumItem,
                                })
                            }
                        >
                            <FastImage
                                style={[
                                    styles.cover,
                                    { backgroundColor: palette.surfaceMuted },
                                ]}
                                source={item.coverImg ?? item.artwork}
                                placeholderSource={ImgAsset.albumDefault}
                            />
                            <Text
                                numberOfLines={2}
                                style={[styles.title, { color: palette.text }]}
                            >
                                {item.title ?? t('common.untitledAlbum')}
                            </Text>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.sub,
                                    { color: palette.textTertiary },
                                ]}
                            >
                                {item.artist ?? ''}
                            </Text>
                        </Pressable>
                    )}
                />
            )}
            <MusicBar />
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        listContent: {
            paddingHorizontal: rpx(16),
            paddingTop: rpx(8),
            // 底部播放条悬浮：最后一行专辑能滚出胶囊
            paddingBottom: rpx(MUSIC_BAR_RESERVE),
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        cell: {
            flex: 1,
            padding: rpx(8),
        },
        tabs: {
            flexDirection: 'row',
            paddingHorizontal: rpx(16),
            paddingTop: rpx(4),
            gap: rpx(10),
        },
        tab: {
            paddingHorizontal: rpx(18),
            paddingVertical: rpx(8),
            borderRadius: rpx(999),
        },
        tabText: {
            fontSize: rpx(22),
        },
        tabNote: {
            fontSize: rpx(16),
            marginTop: rpx(2),
        },
        cover: {
            width: '100%',
            aspectRatio: 1,
            borderRadius: rpx(14),
        },
        title: {
            fontSize: rpx(26),
            marginTop: rpx(10),
        },
        sub: {
            fontSize: rpx(20),
            marginTop: rpx(4),
        },
        errorWrap: {
            flex: 1,
            minHeight: rpx(540),
            justifyContent: 'center',
            alignItems: 'center',
            gap: rpx(28),
            paddingHorizontal: rpx(64),
        },
        errorTitle: {
            fontSize: rpx(28),
            fontWeight: '600',
        },
        errorHint: {
            fontSize: rpx(22),
            textAlign: 'center',
        },
        retryBtn: {
            minHeight: rpx(88),
            paddingHorizontal: rpx(56),
            borderRadius: rpx(44),
            alignItems: 'center',
            justifyContent: 'center',
        },
    }),
);
