import AppText from '@ft/base/appText';
import FastImage from '@ft/base/fastImage';
import { loadArtistBatch } from '@ft/core/artistWall';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

/** 一批展示歌手数 */
const BATCH_SIZE = 20;

/**
 * 歌手列表页主体
 *
 * 复用 `core/artistWall` 跨源聚合（歌手榜优先，回退关键词池），头像 / 名字缺省兜底：
 * 头像为空用首字圆形占位，名字为空显「未知歌手」，避免只剩暖色占位块。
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
    const [batch, setBatch] = useState(0);
    const seenRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        let alive = true;
        setLoading(true);
        loadArtistBatch(batch, BATCH_SIZE, seenRef.current)
            .then(({ artists: next, pluginHash: hash }) => {
                if (!alive) return;
                setArtists(next);
                setPluginHash(hash);
                next.forEach(a =>
                    seenRef.current.add(`${a.platform ?? 'local'}@${a.id}`),
                );
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [batch]);

    const unknownArtist = t('timeline.unknownArtist');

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

            {loading ? (
                <View style={styles.grid}>
                    {Array.from({ length: 8 }, (_, i) => (
                        <View
                            key={i}
                            style={[
                                styles.cell,
                                { width: isWide ? '20%' : '25%' },
                            ]}
                        >
                            <View
                                style={[
                                    styles.avatar,
                                    { backgroundColor: palette.surfaceMuted },
                                ]}
                            />
                        </View>
                    ))}
                </View>
            ) : artists.length === 0 ? (
                <View style={styles.empty}>
                    <AppText
                        numberOfLines={2}
                        style={[
                            styles.emptyText,
                            { color: palette.textTertiary },
                        ]}
                    >
                        {t('home.listEmptyHint')}
                    </AppText>
                </View>
            ) : (
                <View style={styles.grid}>
                    {artists.map(artist => {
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
                                style={[
                                    styles.cell,
                                    { width: isWide ? '20%' : '25%' },
                                ]}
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
                    })}
                </View>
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
        grid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            paddingHorizontal: rpx(32),
        },
        cell: {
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
        empty: {
            paddingVertical: rpx(120),
            alignItems: 'center',
            paddingHorizontal: rpx(32),
        },
        emptyText: {
            fontSize: rpx(24),
            textAlign: 'center',
        },
    }),
);
