/**
 * 板块：免费听
 *
 * 数据取自 `core/freeSongs`：候选池剔除付费/VIP、试听片段、需登录曲目，
 * 剩下的免费完整曲去重洗牌。这里只负责长条歌曲行渲染。
 * 音源不提供候选时整块隐藏。
 */
import { loadFreeSongs } from '@ft/core/freeSongs';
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

type FreeCache = {
    songs: IMusic.IMusicItem[];
    platform: string;
};

/** 列表展示条数 */
const LIST_COUNT = 10;

export default function FreeSection({ refreshToken, onRefreshDone }: IProps) {
    const { t } = useI18N();
    const onDoneRef = useRef(onRefreshDone);
    onDoneRef.current = onRefreshDone;
    const cacheKey = getDiscoverCacheKey('freeSongs');
    const initial =
        getMemoryCache<FreeCache>(cacheKey) ??
        readEnvelope<FreeCache>(cacheKey)?.data;
    const [songs, setSongs] = useState<IMusic.IMusicItem[]>(
        initial?.songs ?? [],
    );
    const [loading, setLoading] = useState(!initial?.songs?.length);

    useEffect(() => {
        let alive = true;
        loadFreeSongs()
            .then(({ songs: next, platform }) => {
                if (!alive) return;
                writeDiscoverCache<FreeCache>(cacheKey, {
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
                <SectionHeader title={t('home.freeTitle')} />
            </View>
            {!songs.length ? (
                <SectionSkeleton count={3} coverHeight={92} variant="list" />
            ) : (
                <View style={styles.list}>
                    {songs.slice(0, LIST_COUNT).map((song, index) => (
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
            paddingHorizontal: rpx(32),
        },
        list: {
            paddingHorizontal: rpx(32),
        },
    }),
);
