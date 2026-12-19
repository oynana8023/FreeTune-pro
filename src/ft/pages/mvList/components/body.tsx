import AppText from '@ft/base/appText';
import FastImage from '@ft/base/fastImage';
import { loadMvBatch, mvKey } from '@ft/core/mvWall';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

/** 一批展示 MV 数 */
const BATCH_SIZE = 12;

/**
 * MV 列表页主体
 *
 * 复用 `core/mvWall` 聚合层：优先全站 MV 流，否则以榜单歌曲为种子反查可出的 MV。
 * 不做分类 / 榜单排序；「换一批」换种子重新反查，跨批次强去重。点卡片进 MV 剧场。
 */
export default function Body() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const isWide = useBreakpoint() !== 'compact';

    const [mvs, setMvs] = useState<IMv.IMvItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [batch, setBatch] = useState(0);
    const seenRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        let alive = true;
        setLoading(true);
        loadMvBatch(batch, BATCH_SIZE, seenRef.current)
            .then(({ mvs: next }) => {
                if (!alive) return;
                setMvs(next);
                next.forEach(mv => seenRef.current.add(mvKey(mv)));
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [batch]);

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
                    {t('home.mvWallTitle')}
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
                    {Array.from({ length: 6 }, (_, i) => (
                        <View
                            key={i}
                            style={[
                                styles.cell,
                                isWide ? styles.cellWide : styles.cellNarrow,
                            ]}
                        >
                            <View
                                style={[
                                    styles.cover,
                                    { backgroundColor: palette.surfaceMuted },
                                ]}
                            />
                        </View>
                    ))}
                </View>
            ) : mvs.length === 0 ? (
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
                    ))}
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
