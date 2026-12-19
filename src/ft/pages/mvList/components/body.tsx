import AppText from '@ft/base/appText';
import FastImage from '@ft/base/fastImage';
import Icon from '@ft/base/icon';
import Skeleton from '@ft/base/skeleton';
import { loadMvBatch, mvKey } from '@ft/core/mvWall';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

/** 一批展示 MV 数 */
const BATCH_SIZE = 12;

/**
 * MV 列表页主体
 *
 * 复用 `core/mvWall` 聚合层：优先全站 MV 流，否则以榜单歌曲为种子反查可出的 MV。
 * 不做分类 / 榜单排序；「换一批」换种子重新反查，跨批次强去重。点卡片进 MV 剧场。
 * FlashList 网格可纵向滚动，底部给悬浮播放条预留高度，避免最后一行被胶囊压住。
 */
export default function Body() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const isWide = useBreakpoint() !== 'compact';

    const [mvs, setMvs] = useState<IMv.IMvItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [batch, setBatch] = useState(0);
    const seenRef = useRef<Set<string>>(new Set());

    const load = useCallback(() => {
        let alive = true;
        setLoading(true);
        setError(false);
        loadMvBatch(batch, BATCH_SIZE, seenRef.current)
            .then(({ mvs: next, failed }) => {
                if (!alive) return;
                setMvs(next);
                setError(failed);
                next.forEach(mv => seenRef.current.add(mvKey(mv)));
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

    const columns = isWide ? 3 : 2;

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
                    {t('home.mvTitle')}
                </AppText>
                <Pressable hitSlop={12} onPress={() => setBatch(b => b + 1)}>
                    <AppText
                        style={[styles.refresh, { color: palette.accentDeep }]}
                    >
                        {t('home.refreshBatch')}
                    </AppText>
                </Pressable>
            </View>

            {loading && mvs.length === 0 ? (
                <View style={styles.skeletonGrid}>
                    {Array.from({ length: 6 }, (_, index) => (
                        <View
                            key={index}
                            style={[
                                styles.skeletonCell,
                                { width: isWide ? '33.33%' : '50%' },
                            ]}
                        >
                            <View style={styles.skeletonCover}>
                                <Skeleton
                                    width="100%"
                                    height="100%"
                                    radius={rpx(16)}
                                />
                            </View>
                            <Skeleton
                                width="80%"
                                height={rpx(10)}
                                radius={rpx(5)}
                                style={styles.skeletonName}
                            />
                        </View>
                    ))}
                </View>
            ) : (
                <FlashList
                    data={mvs}
                    numColumns={columns}
                    keyExtractor={item => mvKey(item)}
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
                    renderItem={({ item: mv }) => (
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={mv.title}
                            hitSlop={8}
                            onPress={() =>
                                navigate(ROUTE_PATH.MV_DETAIL, {
                                    mvItem: mv,
                                    musicItem: mv.musicItem,
                                })
                            }
                            style={styles.cell}
                        >
                            <View style={styles.coverWrap}>
                                <FastImage
                                    style={styles.cover}
                                    source={mv.artwork}
                                />
                                <View
                                    style={[
                                        styles.badge,
                                        { backgroundColor: palette.badgeBg },
                                    ]}
                                >
                                    <AppText
                                        style={[
                                            styles.badgeText,
                                            { color: palette.badgeText },
                                        ]}
                                    >
                                        MV
                                    </AppText>
                                </View>
                            </View>
                            <AppText
                                numberOfLines={1}
                                style={[styles.title, { color: palette.text }]}
                            >
                                {mv.title}
                            </AppText>
                            {mv.artist ? (
                                <AppText
                                    numberOfLines={1}
                                    style={[
                                        styles.artist,
                                        { color: palette.textTertiary },
                                    ]}
                                >
                                    {mv.artist}
                                </AppText>
                            ) : null}
                        </Pressable>
                    )}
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
            paddingRight: rpx(12),
            marginBottom: rpx(20),
        },
        skeletonCover: {
            width: '100%',
            aspectRatio: '16 / 9',
            borderRadius: rpx(16),
            overflow: 'hidden',
        },
        skeletonName: {
            marginTop: rpx(8),
        },
        cell: {
            flex: 1,
            paddingRight: rpx(12),
            marginBottom: rpx(20),
        },
        coverWrap: {
            borderRadius: rpx(16),
            overflow: 'hidden',
        },
        cover: {
            width: '100%',
            aspectRatio: '16 / 9',
            borderRadius: rpx(16),
        },
        badge: {
            position: 'absolute',
            right: rpx(8),
            bottom: rpx(8),
            paddingHorizontal: rpx(8),
            paddingVertical: rpx(2),
            borderRadius: rpx(6),
        },
        badgeText: {
            fontSize: rpx(18),
            fontWeight: '700',
        },
        title: {
            marginTop: rpx(8),
            fontSize: rpx(22),
            fontWeight: '600',
        },
        artist: {
            marginTop: rpx(2),
            fontSize: rpx(18),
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
