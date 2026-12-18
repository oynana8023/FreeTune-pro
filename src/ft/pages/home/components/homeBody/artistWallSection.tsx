/**
 * 板块：歌手墙
 *
 * 优先歌手榜 getArtistList 取歌手头像平铺；无该能力时回退关键词池 search(type=artist)。
 * 上游带地区/性别/团体字段就顺带展示，没有就纯墙。点歌手进详情，
 * 复用 getArtistWorks（歌曲/专辑）+ getArtistImages（写真）。
 * 「换一批」递增批次、换下一片关键词/翻页重新拉取。无 search 与歌手榜能力整块隐藏。
 */
import Text from '@ft/base/appText';
import FastImage from '@ft/base/fastImage';
import { loadArtistBatch } from '@ft/core/artistWall';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import SectionHeader from './sectionHeader';
import SectionSkeleton from './sectionSkeleton';

interface IProps {
    refreshToken: number;
    onRefreshDone?: () => void;
}

/** 一批展示歌手数 */
const WALL_SIZE = 20;

export default function ArtistWallSection({
    refreshToken,
    onRefreshDone,
}: IProps) {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const isWide = useBreakpoint() !== 'compact';
    const onDoneRef = useRef(onRefreshDone);
    onDoneRef.current = onRefreshDone;
    const [artists, setArtists] = useState<IArtist.IArtistItemBase[]>([]);
    const [pluginHash, setPluginHash] = useState('');
    const [loading, setLoading] = useState(true);
    const [batch, setBatch] = useState(0);
    /** 已展示歌手键（跨批次去重）；整墙刷新重置，换一批累积 */
    const seenRef = useRef<Set<string>>(new Set());
    const prevRefreshRef = useRef(refreshToken);

    useEffect(() => {
        // 整墙刷新（refreshToken 变化）清空已展示集合；换一批仅累积
        if (prevRefreshRef.current !== refreshToken) {
            prevRefreshRef.current = refreshToken;
            seenRef.current.clear();
        }
        let alive = true;
        setLoading(true);
        loadArtistBatch(batch, WALL_SIZE, seenRef.current)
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
                onDoneRef.current?.();
            });
        return () => {
            alive = false;
        };
    }, [refreshToken, batch]);

    if (!artists.length && !loading) {
        return null;
    }

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader
                    title={t('home.artistWallTitle')}
                    actionText={t('home.refreshBatch')}
                    loading={loading}
                    onAction={() => setBatch(b => b + 1)}
                />
            </View>
            {!artists.length ? (
                <SectionSkeleton count={4} coverHeight={120} variant="circle" />
            ) : (
                <View style={styles.grid}>
                    {artists.map(artist => (
                        <Pressable
                            key={`${artist.platform}-${artist.id}`}
                            accessibilityRole="button"
                            accessibilityLabel={artist.name}
                            hitSlop={8}
                            onPress={() =>
                                navigate(ROUTE_PATH.ARTIST_DETAIL, {
                                    artistItem: artist as IArtist.IArtistItem,
                                    pluginHash: artist.sourceHash ?? pluginHash,
                                })
                            }
                            style={({ pressed }) => [
                                styles.cell,
                                {
                                    width: isWide ? '20%' : '25%',
                                    opacity: pressed ? 0.7 : 1,
                                },
                            ]}
                        >
                            <View
                                style={[
                                    styles.avatarWrap,
                                    { backgroundColor: palette.surfaceMuted },
                                ]}
                            >
                                <FastImage
                                    style={styles.avatar}
                                    source={artist.avatar}
                                    placeholderSource={ImgAsset.albumDefault}
                                />
                            </View>
                            <Text
                                numberOfLines={1}
                                style={[styles.name, { color: palette.text }]}
                            >
                                {artist.name}
                            </Text>
                        </Pressable>
                    ))}
                </View>
            )}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        section: {
            marginTop: rpx(24),
        },
        sectionHeaderWrapper: {
            paddingHorizontal: rpx(32),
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
        avatarWrap: {
            width: rpx(120),
            height: rpx(120),
            borderRadius: rpx(60),
            overflow: 'hidden',
        },
        avatar: {
            width: '100%',
            height: '100%',
        },
        name: {
            marginTop: rpx(10),
            fontSize: rpx(22),
            fontWeight: '600',
            maxWidth: rpx(120),
        },
    }),
);
