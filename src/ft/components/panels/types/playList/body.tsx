import Icon from '@ft/base/icon';
import IconButton from '@ft/base/iconButton';
import ListEmpty from '@ft/base/listEmpty';
import Loading from '@ft/base/loading';
import Tag from '@ft/base/tag';
import ThemeText from '@ft/base/themeText';
import { useI18N } from '@ft/i18n';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { fontSizeConst } from '@ft/tokens/uiConst';
import { isSameMediaItem } from '@ft/utils/mediaUtils';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { FlashList, FlashListRef } from '@shopify/flash-list';
import React, { useMemo, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import TrackPlayer, {
    useCurrentMusic,
    usePlayList,
} from '@/compat/trackPlayer';

const ITEM_HEIGHT = rpx(92);
const ITEM_WIDTH = rpx(750);

interface IPlayListProps {
    item: IMusic.IMusicItem;
    isCurrentMusic: boolean;
    index: number;
}

function PlayListItemInner(props: IPlayListProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const { item, isCurrentMusic, index } = props;

    return (
        <Pressable
            hitSlop={8}
            onPress={() => {
                TrackPlayer.play(item);
            }}
            style={style.musicItem}
        >
            {/* 序号 / 播放中律动图标 */}
            {isCurrentMusic ? (
                <Icon
                    name="musical-note"
                    color={palette.accent ?? palette.accent}
                    size={fontSizeConst.content}
                    style={style.indexSlot}
                />
            ) : (
                <ThemeText
                    style={[style.indexSlot, style.indexNumber]}
                    fontColor="textSecondary"
                    fontSize="description"
                >
                    {String(index + 1).padStart(2, '0')}
                </ThemeText>
            )}
            <View style={style.songInfo}>
                <ThemeText
                    style={[
                        style.musicItemTitle,
                        {
                            color: isCurrentMusic
                                ? palette.accent ?? palette.accent
                                : palette.text,
                        },
                    ]}
                    ellipsizeMode="tail"
                    numberOfLines={1}
                >
                    {item.title}
                </ThemeText>
                <ThemeText
                    style={style.artist}
                    fontColor="textSecondary"
                    fontSize="description"
                    ellipsizeMode="tail"
                    numberOfLines={1}
                >
                    {item.artist ?? t('common.unknownArtist')}
                </ThemeText>
            </View>
            <Tag tagName={item.platform} />
            <IconButton
                style={{ marginLeft: rpx(14) }}
                name="x-mark"
                sizeType="small"
                onPress={() => {
                    TrackPlayer.remove(item);
                }}
            />
        </Pressable>
    );
}

const PlayListItem = React.memo(
    PlayListItemInner,
    (prev, next) =>
        !!isSameMediaItem(prev.item, next.item) &&
        prev.isCurrentMusic === next.isCurrentMusic,
);

interface IBodyProps {
    loading?: boolean;
}
export default function Body(props: IBodyProps) {
    const { loading } = props;
    const playList = usePlayList();
    const currentMusicItem = useCurrentMusic();
    const listRef = useRef<FlashListRef<IMusic.IMusicItem> | null>(null);
    const safeAreaInsets = useSafeAreaInsets();

    const initIndex = useMemo(() => {
        const id = playList.findIndex(_ =>
            isSameMediaItem(currentMusicItem, _),
        );

        if (id !== -1) {
            return id;
        }
        return undefined;
    }, [playList, currentMusicItem]);

    const renderItem = ({
        item,
        index,
    }: {
        item: IMusic.IMusicItem;
        index: number;
    }) => {
        return (
            <PlayListItem
                item={item}
                index={index}
                isCurrentMusic={!!isSameMediaItem(item, currentMusicItem)}
            />
        );
    };

    return loading ? (
        <Loading />
    ) : (
        <View
            style={[
                style.playList,
                {
                    paddingBottom: safeAreaInsets.bottom,
                },
            ]}
        >
            <FlashList
                ref={_ => {
                    listRef.current =
                        _ as FlashListRef<IMusic.IMusicItem> | null;
                }}
                extraData={{ currentMusicItem }}
                data={playList}
                initialScrollIndex={initIndex}
                ListEmptyComponent={
                    <ListEmpty state={RequestStateCode.FINISHED} />
                }
                renderItem={renderItem}
            />
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        playList: {
            width: rpx(750),
            flex: 1,
        },
        indexSlot: {
            width: rpx(52),
            textAlign: 'center',
        },
        indexNumber: {
            fontVariant: ['tabular-nums'],
        },
        songInfo: {
            flex: 1,
            marginRight: rpx(12),
            justifyContent: 'center',
        },
        musicItem: {
            width: ITEM_WIDTH,
            height: ITEM_HEIGHT,
            paddingHorizontal: rpx(24),
            flexDirection: 'row',
            alignItems: 'center',
        },
        // 关键：songInfo 是 column 布局，标题不能设 flex:1（会撑满整行高度、把歌手挤远）。
        // 用固定 lineHeight 让"歌名 + 歌手"两行紧凑排列，行间关系稳定可控。
        musicItemTitle: {
            lineHeight: rpx(38),
        },
        artist: {
            marginTop: rpx(2),
            lineHeight: rpx(30),
        },
    }),
);
