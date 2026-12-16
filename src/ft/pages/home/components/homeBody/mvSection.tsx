/**
 * 板块：MV 精选
 *
 * 音源没有「热门 MV 榜」这种接口（协议里 MV 只能按歌曲查），
 * 所以这里用最省请求的取法：拿第一个榜单第一页的歌，
 * 并发探测前 20 首（有 mvid 直接对版构造，没有才走严格标题搜索），
 * 命中就取该歌第一条 MV，凑满 6 条展示。
 *
 * 音源不支持 getMusicMVs / getVideoUrl，或一条都没探测到时，整块隐藏。
 */
import FastImage from '@ft/base/fastImage';
import { listMusicMVs } from '@ft/core/mv';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { errorLog } from '@ft/utils/log';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import PluginManager from '@/compat/pluginManager';

import SectionHeader from './sectionHeader';
import SectionSkeleton from './sectionSkeleton';

const MAX_CARDS = 6;
const PROBE_COUNT = 20;
const PROBE_CONCURRENCY = 4;

interface IProps {
    refreshToken: number;
    onRefreshDone?: () => void;
}

export default function MvSection({ refreshToken, onRefreshDone }: IProps) {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const onDoneRef = useRef(onRefreshDone);
    onDoneRef.current = onRefreshDone;
    const [mvs, setMvs] = useState<IMv.IMvItem[]>([]);
    // MV 需要逐首探歌再查视频，是首页最慢的一块，加载期必须给占位，
    // 否则这一块迟迟不出现、下面板块先出来又被顶下去
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        const plugins =
            PluginManager.getSortedPluginsWithAbility('getTopLists');
        if (!plugins.length) {
            setMvs([]);
            setLoading(false);
            onDoneRef.current?.();
            return;
        }

        (async () => {
            for (const plugin of plugins) {
                try {
                    // 能力探测：没有 MV 两个方法直接跳过这个音源
                    const methods = plugin.methods as unknown as Record<
                        string,
                        ((...a: unknown[]) => Promise<any>) | undefined
                    >;
                    if (!methods.getMusicMVs || !methods.getVideoUrl) {
                        continue;
                    }
                    const groups = await plugin.methods?.getTopLists?.();
                    const firstCard = (groups ?? [])[0]?.data?.[0];
                    if (!firstCard) continue;
                    const detail = await methods.getTopListDetail?.(
                        firstCard,
                        1,
                    );
                    const songs: IMusic.IMusicItem[] = (detail?.musicList ?? [])
                        .filter((it: IMusic.IMusicItem) => it?.id)
                        .slice(0, PROBE_COUNT);
                    if (!songs.length) continue;

                    /*
                     * 直接按歌曲查 MV：音源即使拿不到 mvid，也会按「标题+歌手」
                     * 搜一次 MV。以前先卡 mvid>0 才查，结果整块永远是空的。
                     */
                    const found: IMv.IMvItem[] = [];
                    const seen = new Set<string>();
                    let cursor = 0;
                    const worker = async () => {
                        while (
                            cursor < songs.length &&
                            found.length < MAX_CARDS
                        ) {
                            const song = songs[cursor++];
                            if (!song) continue;
                            const list = await listMusicMVs(song, 1);
                            const first = list[0];
                            if (
                                first &&
                                !seen.has(first.id) &&
                                found.length < MAX_CARDS
                            ) {
                                seen.add(first.id);
                                found.push(first);
                            }
                        }
                    };
                    await Promise.all(
                        Array.from(
                            {
                                length: Math.min(
                                    PROBE_CONCURRENCY,
                                    songs.length,
                                ),
                            },
                            worker,
                        ),
                    );

                    if (found.length) {
                        if (alive) setMvs(found);
                        break;
                    }
                } catch (e) {
                    errorLog('MV 精选拉取失败', `${plugin.hash} ${String(e)}`);
                }
            }
            if (alive) setLoading(false);
            onDoneRef.current?.();
        })();

        return () => {
            alive = false;
        };
    }, [refreshToken]);

    const visible = useMemo(() => mvs.slice(0, MAX_CARDS), [mvs]);

    if (!visible.length && !loading) {
        return null;
    }

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader title={t('home.mvTitle')} />
            </View>
            {!visible.length ? (
                <SectionSkeleton count={3} coverHeight={180} />
            ) : null}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.rail}
            >
                {visible.map(mv => (
                    <Pressable hitSlop={8}
                        key={mv.id}
                        onPress={() =>
                            navigate(ROUTE_PATH.MV_DETAIL, {
                                mvItem: mv,
                                musicItem: mv.musicItem,
                            })
                        }
                        style={styles.card}
                    >
                        <View style={styles.coverWrap}>
                            <FastImage
                                style={styles.cover}
                                source={mv.artwork}
                                placeholderSource={ImgAsset.albumDefault}
                            />
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>MV</Text>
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
            </ScrollView>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        section: { marginTop: rpx(24) },
        sectionHeaderWrapper: { paddingHorizontal: rpx(16) },
        rail: { paddingHorizontal: rpx(16), paddingTop: rpx(12) },
        card: { width: rpx(220), marginRight: rpx(16) },
        coverWrap: { borderRadius: rpx(16), overflow: 'hidden' },
        cover: { width: rpx(220), height: rpx(124), borderRadius: rpx(16) },
        badge: {
            position: 'absolute',
            right: rpx(8),
            bottom: rpx(8),
            paddingHorizontal: rpx(8),
            paddingVertical: rpx(2),
            borderRadius: rpx(6),
            backgroundColor: 'rgba(0,0,0,0.55)',
        },
        badgeText: { color: '#FFFFFF', fontSize: rpx(18), fontWeight: '700' },
        title: { marginTop: rpx(8), fontSize: rpx(22), fontWeight: '600' },
        artist: { marginTop: rpx(2), fontSize: rpx(18) },
    }),
);
