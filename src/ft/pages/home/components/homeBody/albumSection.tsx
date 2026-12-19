/**
 * 板块：新碟速递
 *
 * 优先音源独立新碟方法 `getNewAlbums()`；无该能力时回退榜单分组里的「新碟速递」。
 * 取数逻辑统一在 `@ft/core/newReleases`，这里只负责渲染横向卡片。
 * 音源不提供新碟数据时整块不渲染，而不是留一个永远空的板块。
 */
import { loadNewReleases, toAlbumDetailItem } from '@ft/core/newReleases';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import {
    getDiscoverCacheKey,
    getMemoryCache,
    writeDiscoverCache,
} from '@ft/utils/discoverPrefetch';
import { readEnvelope } from '@ft/utils/queryCache';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CardRail, SheetCard } from './cardRail';
import SectionHeader from './sectionHeader';
import SectionSkeleton from './sectionSkeleton';

interface IProps {
    refreshToken: number;
    onRefreshDone?: () => void;
}

export default function AlbumSection({ refreshToken, onRefreshDone }: IProps) {
    const { t } = useI18N();
    const navigate = useNavigate();
    const onDoneRef = useRef(onRefreshDone);
    onDoneRef.current = onRefreshDone;
    const cacheKey = getDiscoverCacheKey('newReleases');
    type AlbumCache = {
        albums: IMusic.IMusicSheetItemBase[];
        platform: string;
    };
    // 首帧读上次结果，冷启动不全屏等网络
    const initial =
        getMemoryCache<AlbumCache>(cacheKey) ??
        readEnvelope<AlbumCache>(cacheKey)?.data;
    const [albums, setAlbums] = useState<IMusic.IMusicSheetItemBase[]>(
        initial?.albums ?? [],
    );
    /** 数据来自哪个音源插件：专辑页靠它反查插件，不能用 "netease" 糊弄 */
    const [albumPlatform, setAlbumPlatform] = useState(initial?.platform ?? '');
    // 首帧没有缓存就上骨架，避免这一块迟迟不出现把下面板块往上拽
    const [loading, setLoading] = useState(!initial?.albums?.length);

    useEffect(() => {
        let alive = true;
        loadNewReleases()
            .then(({ items, platform }) => {
                if (!alive) return;
                // 每次刷新换一批随机专辑，首页不总是那几张固定封面
                const shuffled = [...items].sort(() => Math.random() - 0.5);
                const next = shuffled.slice(0, 8);
                // 和歌单/榜单同一套缓存口径：下次进页面先秒出这批封面，
                // 再按刷新令牌决定拉新的一批
                writeDiscoverCache<AlbumCache>(cacheKey, {
                    albums: next,
                    platform,
                });
                setAlbums(next);
                setAlbumPlatform(platform);
            })
            .finally(() => {
                if (alive) setLoading(false);
                onDoneRef.current?.();
            });
        return () => {
            alive = false;
        };
    }, [refreshToken, cacheKey]);

    if (!albums.length && !loading) {
        return null;
    }

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader
                    title={t('home.albumTitle')}
                    actionText={t('home.allWithArrow')}
                    onAction={() => navigate(ROUTE_PATH.NEW_ALBUM_LIST)}
                />
            </View>
            {!albums.length ? (
                <SectionSkeleton count={4} />
            ) : (
                <CardRail>
                    {albums.map(item => (
                        <SheetCard
                            key={`${item.platform}-${item.id}`}
                            title={item.title ?? t('common.untitledAlbum')}
                            sub={item.artist}
                            cover={item.coverImg ?? item.artwork}
                            onPress={() =>
                                navigate(ROUTE_PATH.ALBUM_DETAIL, {
                                    albumItem: toAlbumDetailItem(
                                        item,
                                        albumPlatform || item.platform,
                                    ) as unknown as IAlbum.IAlbumItem,
                                })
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
