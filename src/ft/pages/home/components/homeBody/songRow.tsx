/**
 * 长条歌曲行（免费听 / 为你推荐复用）
 *
 * 封面 + 标题/歌手 + 收藏 + 更多操作；点击整行替换播放列表起播。
 * 操作口径与精选榜 FeaturedSongRow 保持一致，避免两套交互。
 */
import Text from '@ft/base/appText';
import FastImage from '@ft/base/fastImage';
import Icon from '@ft/base/icon';
import { showPanel } from '@ft/components/panels/usePanel';
import { useI18N } from '@ft/i18n';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import MusicSheet, { useFavorite } from '@/compat/musicSheet';
import TrackPlayer from '@/compat/trackPlayer';

interface ISongRowProps {
    song: IMusic.IMusicItem;
    allSongs: IMusic.IMusicItem[];
}

export function SongRow({ song, allSongs }: ISongRowProps) {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const isFavorite = useFavorite(song);

    return (
        <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('featured.viewA11y', {
                title: `${song.title} · ${
                    song.artist ?? t('timeline.unknownArtist')
                }`,
            })}
            onPress={() => TrackPlayer.playWithReplacePlayList(song, allSongs)}
            style={({ pressed }) => [
                styles.songRow,
                {
                    backgroundColor: pressed
                        ? palette.accentSoft
                        : 'transparent',
                },
            ]}
        >
            <FastImage
                style={styles.cover}
                source={song.artwork}
                placeholderSource={ImgAsset.albumDefault}
            />
            <View style={styles.songInfo}>
                <Text
                    numberOfLines={1}
                    style={[styles.songTitle, { color: palette.text }]}
                >
                    {song.title}
                </Text>
                <Text
                    numberOfLines={1}
                    style={[styles.songArtist, { color: palette.textTertiary }]}
                >
                    {song.artist ?? t('timeline.unknownArtist')}
                </Text>
            </View>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                    isFavorite ? t('player.a11y.unlike') : t('player.a11y.like')
                }
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                onPress={() => {
                    if (isFavorite) {
                        MusicSheet.removeMusic(
                            MusicSheet.defaultSheet.id,
                            song,
                        );
                    } else {
                        MusicSheet.addMusic(MusicSheet.defaultSheet.id, song);
                    }
                }}
                style={styles.songAction}
            >
                <Icon
                    name={isFavorite ? 'heart' : 'heart-outline'}
                    size={rpx(38)}
                    color={
                        isFavorite ? palette.favorite : palette.textSecondary
                    }
                />
            </Pressable>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('player.a11y.more')}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                onPress={() =>
                    showPanel('MusicItemOptions', { musicItem: song })
                }
                style={styles.songAction}
            >
                <Icon
                    name="ellipsis-vertical"
                    size={rpx(38)}
                    color={palette.textSecondary}
                />
            </Pressable>
        </Pressable>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        songRow: {
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: rpx(112),
            paddingVertical: rpx(12),
            paddingHorizontal: rpx(8),
            borderRadius: rpx(12),
        },
        cover: {
            width: rpx(92),
            height: rpx(92),
            borderRadius: rpx(12),
            marginRight: rpx(18),
        },
        songInfo: {
            flex: 1,
            justifyContent: 'center',
            overflow: 'hidden',
        },
        songTitle: {
            fontSize: rpx(27),
            fontWeight: '700',
            lineHeight: rpx(38),
        },
        songArtist: {
            fontSize: rpx(21),
            lineHeight: rpx(32),
            marginTop: rpx(2),
        },
        songAction: {
            width: rpx(60),
            height: rpx(60),
            alignItems: 'center',
            justifyContent: 'center',
            marginLeft: rpx(2),
        },
    }),
);
