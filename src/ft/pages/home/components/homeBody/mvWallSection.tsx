/**
 * 板块：MV 墙
 *
 * 一期：协议无全站 MV 列表，以榜单歌曲为种子逐首反查可出的 MV，卡片平铺；
 * 不做榜单/分类排序。「换一批」递增批次、换一段种子重新反查。
 * 点开复用现有 MV 剧场，getVideoUrl 点播放瞬间现取。无 MV 能力整块隐藏。
 */
import FastImage from '@ft/base/fastImage';
import { loadMvBatch, mvKey } from '@ft/core/mvWall';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import SectionHeader from './sectionHeader';
import SectionSkeleton from './sectionSkeleton';

interface IProps {
    refreshToken: number;
    onRefreshDone?: () => void;
}

/** 一批展示 MV 数 */
const WALL_SIZE = 12;

export default function MvWallSection({ refreshToken, onRefreshDone }: IProps) {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const isWide = useBreakpoint() !== 'compact';
    const onDoneRef = useRef(onRefreshDone);
    onDoneRef.current = onRefreshDone;
    const [mvs, setMvs] = useState<IMv.IMvItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [batch, setBatch] = useState(0);
    /** 已展示 MV 键（跨批次去重）；整墙刷新重置，换一批累积 */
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
        loadMvBatch(batch, WALL_SIZE, seenRef.current)
            .then(({ mvs: next }) => {
                if (!alive) return;
                setMvs(next);
                next.forEach(mv => seenRef.current.add(mvKey(mv)));
            })
            .finally(() => {
                if (alive) setLoading(false);
                onDoneRef.current?.();
            });
        return () => {
            alive = false;
        };
    }, [refreshToken, batch]);

    if (!mvs.length && !loading) {
        return null;
    }

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader
                    title={t('home.mvWallTitle')}
                    actionText={t('home.refreshBatch')}
                    loading={loading}
                    onAction={() => setBatch(b => b + 1)}
                />
            </View>
            {!mvs.length ? (
                <SectionSkeleton count={4} coverHeight={124} variant="grid" />
            ) : (
                <View style={styles.grid}>
                    {mvs.map(mv => (
                        <Pressable
                            key={mvKey(mv)}
                            accessibilityRole="button"
                            accessibilityLabel={mv.title}
                            hitSlop={8}
                            onPress={() =>
                                navigate(ROUTE_PATH.MV_DETAIL, {
                                    mvItem: mv,
                                    musicItem: mv.musicItem,
                                })
                            }
                            style={[
                                styles.cell,
                                isWide ? styles.cellWide : styles.cellNarrow,
                            ]}
                        >
                            <View style={styles.coverWrap}>
                                <FastImage
                                    style={styles.cover}
                                    source={mv.artwork}
                                    placeholderSource={ImgAsset.albumDefault}
                                />
                                <View
                                    style={[
                                        styles.badge,
                                        {
                                            backgroundColor: palette.badgeBg,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.badgeText,
                                            {
                                                color: palette.badgeText,
                                            },
                                        ]}
                                    >
                                        MV
                                    </Text>
                                </View>
                            </View>
                            <Text
                                numberOfLines={1}
                                style={[styles.title, { color: palette.text }]}
                            >
                                {mv.title}
                            </Text>
                            <Text
                                numberOfLines={1}
                                style={[
                                    styles.artist,
                                    { color: palette.textTertiary },
                                ]}
                            >
                                {mv.artist ?? ''}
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
            paddingRight: rpx(12),
            marginBottom: rpx(20),
        },
        cellWide: {
            width: '33.33%',
        },
        cellNarrow: {
            width: '50%',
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
    }),
);
