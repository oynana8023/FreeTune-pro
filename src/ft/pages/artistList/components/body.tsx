import AppText from '@ft/base/appText';
import FastImage from '@ft/base/fastImage';
import Icon from '@ft/base/icon';
import Skeleton from '@ft/base/skeleton';
import { loadArtistBatch } from '@ft/core/artistWall';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

/** 一批展示歌手数 */
const BATCH_SIZE = 20;

/**
 * 歌手列表页主体
 *
 * 复用 `core/artistWall` 跨源聚合（歌手榜优先，回退关键词池），字段在聚合层归一兜底：
 * 头像为空用首字圆形占位，名字为空的无效条目已被过滤。
 * 点歌手进歌手详情；「换一批」换一批关键词 / 翻页，跨批次强去重。
 */
export default function Body() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const isWide = useBreakpoint() !== 'compact';

    const [artists, setArtists] = useState<IArtist.IArtistItemBase[]>([]);
    const [pluginHash, setPluginHash] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [batch, setBatch] = useState(0);
    const seenRef = useRef<Set<string>>(new Set());

    const load = useCallback(() => {
        let alive = true;
        setLoading(true);
        setError(false);
        loadArtistBatch(batch, BATCH_SIZE, seenRef.current)
            .then(({ artists: next, pluginHash: hash, failed }) => {
                if (!alive) return;
                setArtists(next);
                setPluginHash(hash);
                setError(failed);
                next.forEach(a =>
                    seenRef.current.add(`${a.platform ?? 'local'}@${a.id}`),
                );
            })
            .catch(() => {
                if (alive) setError(true);
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [batch]);

    useEffect(() => {
        const dispose = load();
        return dispose;
    }, [load]);

    const unknownArtist = t('timeline.unknownArtist');
    const columns = isWide ? 5 : 4;

    return (
        <View style={styles.wrap}>
            <View style={styles.toolbar}>
                <AppText
                    numberOfLines={1}
                    style={[
                        styles.toolbarHint,
                        { color: palette.textSecondary },
                    ]}
                >
                    {t('home.artistWallTitle')}
                </AppText>
                <Pressable hitSlop={12} onPress={() => setBatch(b => b + 1)}>
                    <AppText
                        style={[styles.refresh, { color: palette.accentDeep }]}
                    >
                        {t('home.refreshBatch')}
                    </AppText>
                </Pressable>
            </View>

            {loading && artists.length === 0 ? (
                <View style={styles.skeletonGrid}>
                    {Array.from({ length: 12 }, (_, index) => (
                        <View
                            key={index}
                            style={[
                                styles.skeletonCell,
                                { width: isWide ? '20%' : '25%' },
                            ]}
                        >
                            <Skeleton
                                width={rpx(120)}
                                height={rpx(120)}
                                radius={rpx(60)}
                            />
                            <Skeleton
                                width={rpx(90)}
                                height={rpx(10)}
                                radius={rpx(5)}
                                style={styles.skeletonName}
                            />
                        </View>
                    ))}
                </View>
            ) : (
                <FlashList
                    data={artists}
                    numColumns={columns}
                    keyExtractor={item => `${item.platform}-${item.id}`}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        error ? (
                            <View style={styles.errorWrap}>
                                <Icon
                                    name="exclamation-circle"
                                    size={rpx(72)}
                                    color={palette.warn}
                                />
                                <AppText
                                    style={[
                                        styles.errorTitle,
                                        { color: palette.text },
                                    ]}
                                >
                                    {t('common.error')}
                                </AppText>
                                <AppText
                                    style={[
                                        styles.errorHint,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {t('empty.hint.source')}
                                </AppText>
                                <Pressable
                                    accessibilityRole="button"
                                    onPress={load}
                                    style={[
                                        styles.retryBtn,
                                        { backgroundColor: palette.accentSoft },
                                    ]}
                                >
                                    <AppText style={{ color: palette.text }}>
                                        {t('common.clickToRetry')}
                                    </AppText>
                                </Pressable>
                            </View>
                        ) : (
                            <AppText
                                numberOfLines={2}
                                style={[
                                    styles.emptyText,
                                    { color: palette.textTertiary },
                                ]}
                            >
                                {t('home.listEmptyHint')}
                            </AppText>
                        )
                    }
                    renderItem={({ item: artist }) => {
                        const name = artist.name?.trim() || unknownArtist;
                        const hasAvatar = Boolean(artist.avatar);
                        const initial = name.slice(0, 1);
                        return (
                            <Pressable
                                key={`${artist.platform}-${artist.id}`}
                                accessibilityRole="button"
                                accessibilityLabel={name}
                                hitSlop={8}
                                onPress={() =>
                                    navigate(ROUTE_PATH.ARTIST_DETAIL, {
                                        artistItem:
                                            artist as IArtist.IArtistItem,
                                        pluginHash:
                                            artist.sourceHash ?? pluginHash,
                                    })
                                }
                                style={styles.cell}
                            >
                                <View
                                    style={[
                                        styles.avatar,
                                        {
                                            backgroundColor:
                                                palette.surfaceMuted,
                                        },
                                    ]}
                                >
                                    {hasAvatar ? (
                                        <FastImage
                                            style={styles.avatarImg}
                                            source={artist.avatar}
                                        />
                                    ) : (
                                        <AppText
                                            style={[
                                                styles.initial,
                                                {
                                                    color: palette.textSecondary,
                                                },
                                            ]}
                                        >
                                            {initial}
                                        </AppText>
                                    )}
                                </View>
                                <AppText
                                    numberOfLines={1}
                                    style={[
                                        styles.name,
                                        { color: palette.text },
                                    ]}
                                >
                                    {name}
                                </AppText>
                            </Pressable>
                        );
                    }}
                />
            )}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        wrap: {
            flex: 1,
            paddingTop: rpx(24),
        },
        toolbar: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: rpx(32),
            marginBottom: rpx(20),
        },
        toolbarHint: {
            fontSize: rpx(24),
            fontWeight: '600',
            flex: 1,
        },
        refresh: {
            fontSize: rpx(24),
            fontWeight: '600',
        },
        listContent: {
            paddingHorizontal: rpx(32),
            paddingBottom: rpx(MUSIC_BAR_RESERVE),
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        skeletonGrid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            paddingHorizontal: rpx(32),
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        skeletonCell: {
            alignItems: 'center',
            marginBottom: rpx(20),
        },
        skeletonName: {
            marginTop: rpx(10),
        },
        cell: {
            flex: 1,
            alignItems: 'center',
            marginBottom: rpx(20),
        },
        avatar: {
            width: rpx(120),
            height: rpx(120),
            borderRadius: rpx(60),
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
        },
        avatarImg: {
            width: '100%',
            height: '100%',
        },
        initial: {
            fontSize: rpx(40),
            fontWeight: '700',
        },
        name: {
            marginTop: rpx(10),
            fontSize: rpx(22),
            fontWeight: '600',
            maxWidth: rpx(120),
            textAlign: 'center',
        },
        emptyText: {
            fontSize: rpx(24),
            textAlign: 'center',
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
