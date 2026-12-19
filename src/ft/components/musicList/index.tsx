import Icon from '@ft/base/icon';
import ListEmpty from '@ft/base/listEmpty';
import ListFooter from '@ft/base/listFooter';
import { useIsWideLayout } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { iconSizeConst } from '@ft/tokens/uiConst';
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from '@ft/tokens/uiTokens';
import { hapticTap } from '@ft/utils/haptics';
import { isSameMediaItem } from '@ft/utils/mediaUtils';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { FlashList, FlashListRef } from '@shopify/flash-list';
import React, {
    useRef,
    useCallback,
    useState,
    useEffect,
    useMemo,
} from 'react';
import { FlatListProps, Pressable, StyleSheet, View } from 'react-native';

import TrackPlayer, { useCurrentMusic } from '@/compat/trackPlayer';

import { useInDesktopShell } from '../desktopShell';
import MusicItem from '../mediaItem/musicItem';
import { showPanel } from '../panels/usePanel';

interface IMusicListProps {
    /** 顶部 */
    Header?: FlatListProps<IMusic.IMusicItem>['ListHeaderComponent'];
    /** 音乐列表 */
    musicList?: IMusic.IMusicItem[];
    /** 所在歌单 */
    musicSheet?: IMusic.IMusicSheetItem;
    /** 是否展示序号 */
    showIndex?: boolean;
    /** 点击 */
    onItemPress?: (
        musicItem: IMusic.IMusicItem,
        musicList?: IMusic.IMusicItem[],
    ) => void;
    // 状态
    state: RequestStateCode;
    /** 长按某行（歌单页用来直接进批量编辑） */
    onItemLongPress?: (
        musicItem: IMusic.IMusicItem,
        musicList?: IMusic.IMusicItem[],
    ) => void;
    /** 高亮的音乐 */
    highlightMusicItem?: IMusic.IMusicItem | null;
    /** 是否展示行内竖三点（更多操作改长按整行弹出）；默认 true 保兼容 */
    showMoreIcon?: boolean;
    onRetry?: () => void;
    onLoadMore?: () => void;
}

// 稳定 key：With list 更新/排序时避免复用错位（同一首歌可能出现在多个来源）
const keyExtractor = (item: IMusic.IMusicItem, index: number) =>
    `${item.platform}-${item.id}-${index}`;

/** 音乐列表 */
export default function MusicList(props: IMusicListProps) {
    const {
        Header,
        musicList,
        musicSheet,
        showIndex,
        onItemPress,
        onItemLongPress,
        state,
        onRetry,
        onLoadMore,
        highlightMusicItem,
        showMoreIcon = true,
    } = props;
    const { t } = useI18N();
    const palette = useConceptPalette();
    // 宽屏（侧栏模式）下内容列限宽居中：歌曲行拉满 1000dp 会让眼睛横穿整屏
    const isWide = useIsWideLayout();
    // 底部播放条（MusicBar）悬浮在列表之上：有当前曲时给列表补足 150rpx，
    // 否则最后一行永远压在胶囊下面点不到。桌面外壳下 MusicBar 不渲染，也就不补。
    const currentMusic = useCurrentMusic();
    const inDesktopShell = useInDesktopShell();
    const listBottomPadding = useMemo(
        () =>
            currentMusic && !inDesktopShell
                ? rpx(MUSIC_BAR_RESERVE)
                : undefined,
        [currentMusic, inDesktopShell],
    );
    const flashListRef = useRef<FlashListRef<IMusic.IMusicItem>>(null);
    const [showBadge, setShowBadge] = useState(false);
    const hideTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);

    // 查找高亮项的索引
    const highlightIndex = React.useMemo(() => {
        if (!highlightMusicItem || !musicList) return -1;
        return musicList.findIndex(item =>
            isSameMediaItem(item, highlightMusicItem),
        );
    }, [highlightMusicItem, musicList]);

    // 处理滚动开始
    const handleScrollBegin = useCallback(() => {
        if (highlightIndex !== -1) {
            if (hideTimeoutRef.current) {
                clearTimeout(hideTimeoutRef.current);
            }
            setShowBadge(true);
        }
    }, [highlightIndex]);

    // 处理滚动结束
    const handleScrollEnd = useCallback(() => {
        if (hideTimeoutRef.current) {
            clearTimeout(hideTimeoutRef.current);
        }
        // 5秒后直接隐藏
        hideTimeoutRef.current = setTimeout(() => {
            setShowBadge(false);
        }, 5000);
    }, []);

    // 滚动到高亮项
    const scrollToHighlight = useCallback(() => {
        if (highlightIndex !== -1 && flashListRef.current) {
            flashListRef.current.scrollToIndex({
                index: highlightIndex,
                animated: false,
                viewPosition: 0,
            });
            // 立即隐藏角标
            setShowBadge(false);
            if (hideTimeoutRef.current) {
                clearTimeout(hideTimeoutRef.current);
            }
        }
    }, [highlightIndex]);

    // 清理定时器
    useEffect(() => {
        return () => {
            if (hideTimeoutRef.current) {
                clearTimeout(hideTimeoutRef.current);
            }
        };
    }, []);

    return (
        <View style={[styles.container, isWide ? styles.containerWide : null]}>
            <FlashList
                ref={flashListRef}
                contentContainerStyle={
                    listBottomPadding
                        ? { paddingBottom: listBottomPadding }
                        : undefined
                }
                ListHeaderComponent={Header}
                ListEmptyComponent={
                    <ListEmpty state={state} onRetry={onRetry} />
                }
                ListFooterComponent={
                    musicList?.length ? (
                        <ListFooter state={state} onRetry={onRetry} />
                    ) : null
                }
                extraData={highlightMusicItem}
                data={musicList ?? []}
                keyExtractor={keyExtractor}
                onScrollBeginDrag={handleScrollBegin}
                onScrollEndDrag={handleScrollEnd}
                onMomentumScrollEnd={handleScrollEnd}
                renderItem={({ index, item: musicItem }) => {
                    return (
                        <MusicItem
                            musicItem={musicItem}
                            index={showIndex ? index + 1 : undefined}
                            showMoreIcon={showMoreIcon}
                            onItemPress={() => {
                                if (onItemPress) {
                                    onItemPress(musicItem, musicList);
                                } else {
                                    TrackPlayer.playWithReplacePlayList(
                                        musicItem,
                                        musicList ?? [musicItem],
                                    );
                                }
                            }}
                            musicSheet={musicSheet}
                            onItemLongPress={() => {
                                hapticTap();
                                if (onItemLongPress) {
                                    onItemLongPress(musicItem, musicList);
                                    return;
                                }
                                // 没有定制长按的列表（搜索/榜单/本地…）也要有反馈：
                                // 之前长按在这些页面完全没反应，用户以为没长按到
                                showPanel('MusicItemOptions', {
                                    musicItem,
                                    musicSheet,
                                });
                            }}
                            highlight={isSameMediaItem(
                                musicItem,
                                highlightMusicItem,
                            )}
                        />
                    );
                }}
                onEndReached={() => {
                    if (
                        state === RequestStateCode.IDLE ||
                        state === RequestStateCode.PARTLY_DONE
                    ) {
                        onLoadMore?.();
                    }
                }}
                onEndReachedThreshold={0.1}
                // 预渲染距离：FlashList v2 默认只铺一屏半，快速滑动会看到空白格；
                // 800px 约等于两屏，滚动填充与内存开销的折中点
                drawDistance={800}
            />
            {showBadge && (
                <View style={styles.badge} pointerEvents="box-none">
                    <Pressable
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('musicList.locateCurrent')}
                        style={[
                            styles.badgeButton,
                            { backgroundColor: palette.surfacePanel },
                        ]}
                        onPress={scrollToHighlight}
                    >
                        <Icon
                            name="crosshair"
                            size={iconSizeConst.normal}
                            color={palette.text}
                        />
                    </Pressable>
                </View>
            )}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            flex: 1,
            width: '100%',
        },
        containerWide: {
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        badge: {
            position: 'absolute',
            bottom: rpx(80),
            right: rpx(84),
            zIndex: 1000,
        },
        badgeButton: {
            width: rpx(64),
            height: rpx(64),
            borderRadius: rpx(32),
            justifyContent: 'center',
            alignItems: 'center',
            shadowColor: '#000',
            shadowOffset: {
                width: 0,
                height: 2,
            },
            shadowOpacity: 0.25,
            shadowRadius: 3.84,
            elevation: 5,
        },
    }),
);
