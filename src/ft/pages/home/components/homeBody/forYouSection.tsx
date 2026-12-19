/**
 * 板块：为你推荐
 *
 * 数据取自 `core/forYou`：候选池按听歌习惯评分排序，穿插未听过的小众曲目；
 * 冷启动无历史时退化为随机推荐。「换一批」重新取一批并按习惯重排。
 * 音源不提供候选时整块隐藏。
 */
import { loadForYouSongs } from '@ft/core/forYou';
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

import SectionHeader from './sectionHeader';
import SectionSkeleton from './sectionSkeleton';
import { SongRow } from './songRow';

interface IProps {
    refreshToken: number;
    onRefreshDone?: () => void;
}

type ForYouCache = {
    songs: IMusic.IMusicItem[];
    platform: string;
};

/** 列表展示条数 */
const LIST_COUNT = 10;

export default function ForYouSection({ refreshToken, onRefreshDone }: IProps) {
    const { t } = useI18N();
    const onDoneRef = useRef(onRefreshDone);
    onDoneRef.current = onRefreshDone;
    const cacheKey = getDiscoverCacheKey('forYou');
    const initial =
        getMemoryCache<ForYouCache>(cacheKey) ??
        readEnvelope<ForYouCache>(cacheKey)?.data;
    const [songs, setSongs] = useState<IMusic.IMusicItem[]>(
        initial?.songs ?? [],
    );
    const [loading, setLoading] = useState(!initial?.songs?.length);
    // 换一批批次：递增触发重新取数（候选洗牌 + 习惯重排）
    const [batch, setBatch] = useState(0);

    useEffect(() => {
        let alive = true;
        setLoading(true);
        loadForYouSongs(LIST_COUNT)
            .then(({ songs: next, platform }) => {
                if (!alive) return;
                writeDiscoverCache<ForYouCache>(cacheKey, {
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
    }, [refreshToken, batch, cacheKey]);

    if (!songs.length && !loading) {
        return null;
    }

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader
                    title={t('home.forYouTitle')}
                    actionText={t('home.refreshBatch')}
                    loading={loading}
                    onAction={() => setBatch(b => b + 1)}
                />
            </View>
            {!songs.length ? (
                <SectionSkeleton count={3} coverHeight={92} variant="list" />
            ) : (
                <View style={styles.list}>
                    {songs.map((song, index) => (
                        <SongRow
                            key={`${song.platform}-${song.id}-${index}`}
                            song={song}
                            allSongs={songs}
                        />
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
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: rpx(32),
        },
        list: {
            paddingHorizontal: rpx(32),
            gap: rpx(20),
        },
    }),
);
