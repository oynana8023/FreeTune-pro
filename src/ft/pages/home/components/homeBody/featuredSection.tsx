/**
 * 板块：今日精选
 *
 * 数据取自 `core/featuredSongs`：各榜单抽歌、去重洗牌凑足一批；
 * 这里只负责横向歌曲卡轨渲染，点击整轨替换播放列表起播。
 * 音源不提供榜单数据时整块隐藏。
 */
import { loadFeaturedSongs } from '@ft/core/featuredSongs';
import { useI18N } from '@ft/i18n';
import {
    getDiscoverCacheKey,
    getMemoryCache,
    writeDiscoverCache,
} from '@ft/utils/discoverPrefetch';
import { readEnvelope } from '@ft/utils/queryCache';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import TrackPlayer from '@/compat/trackPlayer';

import { CardRail, MusicCard } from './cardRail';
import SectionHeader from './sectionHeader';
import SectionSkeleton from './sectionSkeleton';

interface IProps {
    refreshToken: number;
    onRefreshDone?: () => void;
}

type FeaturedCache = {
    songs: IMusic.IMusicItem[];
    platform: string;
};

/** 横轨展示条数（缓存整批，展示取前若干） */
const RAIL_COUNT = 10;

export default function FeaturedSection({
    refreshToken,
    onRefreshDone,
}: IProps) {
    const { t } = useI18N();
    const onDoneRef = useRef(onRefreshDone);
    onDoneRef.current = onRefreshDone;
    const cacheKey = getDiscoverCacheKey('featuredSongs');
    const initial =
        getMemoryCache<FeaturedCache>(cacheKey) ??
        readEnvelope<FeaturedCache>(cacheKey)?.data;
    const [songs, setSongs] = useState<IMusic.IMusicItem[]>(
        initial?.songs ?? [],
    );
    const [loading, setLoading] = useState(!initial?.songs?.length);

    useEffect(() => {
        let alive = true;
        loadFeaturedSongs()
            .then(({ songs: next, platform }) => {
                if (!alive) return;
                writeDiscoverCache<FeaturedCache>(cacheKey, {
                    songs: next,
                    platform,
                });
                setSongs(next);
            })
            .finally(() => {
                if (alive) setLoading(false);
                onDoneRef.current?.();
            });
        return () => {
            alive = false;
        };
    }, [refreshToken, cacheKey]);

    if (!songs.length && !loading) {
        return null;
    }

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader title={t('home.featuredTitle')} />
            </View>
            {!songs.length ? (
                <SectionSkeleton count={4} />
            ) : (
                <CardRail>
                    {songs.slice(0, RAIL_COUNT).map((song, index) => (
                        <MusicCard
                            key={`${song.platform}-${song.id}-${index}`}
                            musicItem={song}
                            onPress={() =>
                                TrackPlayer.playWithReplacePlayList(song, songs)
                            }
                        />
                    ))}
                </CardRail>
            )}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        section: {
            flex: 1,
            marginTop: rpx(24),
            minWidth: 0,
        },
        sectionHeaderWrapper: {
            paddingHorizontal: rpx(32),
        },
    }),
);
