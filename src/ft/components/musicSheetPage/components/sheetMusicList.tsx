import HorizontalSafeAreaView from "@ft/base/horizontalSafeAreaView";
import { SkeletonMusicSheet } from "@ft/base/skeleton";
import MusicList from "@ft/components/musicList";
import useOrientation, { useIsWideLayout } from "@ft/hooks/useOrientation";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { RequestStateCode } from "@ft/tokens/commonConst";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import rpx from "@ft/utils/rpx";
import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";



import Config from "@/compat/appConfig";
import TrackPlayer from "@/compat/trackPlayer";

import Header from "./header";


interface IMusicListProps {
    sheetInfo: IMusic.IMusicSheetItem | null;
    musicList?: IMusic.IMusicItem[] | null;
    // 是否可收藏
    canStar?: boolean;
    // 状态
    state: RequestStateCode;
    onRetry?: () => void;
    onLoadMore?: () => void;
    /** 正在播放的歌曲，列表中会高亮并自动滚动定位 */
    highlightMusicItem?: IMusic.IMusicItem | null;
    /** 拉完歌单剩余页（分页列表点歌/播全部时拿到整张歌单） */
    loadFullList?: () => Promise<IMusic.IMusicItem[]>;
}

/**
 * 歌单详情主体
 *
 * 布局（按用户要求统一为「上方信息头 + 下方歌曲列表」）：
 * - 头部：封面在左、歌单描述等内容在右（横向排列）
 * - 歌曲列表：在头部下方全宽展示
 * - 竖屏与宽屏统一该结构，宽屏下信息头限宽居中，避免封面溢出/内容被拉伸重叠。
 */
export default function SheetMusicList(props: IMusicListProps) {
    const {
        sheetInfo,
        musicList,
        canStar,
        state,
        onRetry,
        onLoadMore,
        highlightMusicItem,
        loadFullList,
    } = props;
    const isWide = useIsWideLayout();
    const orientation = useOrientation();
    /** 横屏：左侧信息栏 + 右侧歌曲列表，不再把竖屏头部压在列表上方 */
    const landscape = orientation === "horizontal";
    const navigate = useNavigate();
    // 宽屏下信息头限宽居中，封面/描述不无限拉伸
    const headerMaxWidth = isWide ? MAX_CONTENT_WIDTH : undefined;
    // 静态的居中放进 StyleSheet，只有限宽值来自 props/布局，走 useMemo
    const headerMaxWidthStyle = useMemo(
        () => (headerMaxWidth ? { maxWidth: headerMaxWidth } : undefined),
        [headerMaxWidth],
    );

    const handleItemPress = (
        musicItem: IMusic.IMusicItem,
        currentMusicList?: IMusic.IMusicItem[],
    ) => {
        if (Config.getConfig("basic.clickMusicInAlbum") === "playMusic") {
            TrackPlayer.play(musicItem);
            return;
        }
        // 列表是分页的：点歌时先补齐剩余页，再以整张歌单入队
        const queue = loadFullList
            ? loadFullList().then(list => list.length ? list : (currentMusicList ?? [musicItem]))
            : Promise.resolve(currentMusicList ?? [musicItem]);
        queue.then(list => {
            TrackPlayer.playWithReplacePlayList(musicItem, list);
        });
    };

    if (!musicList) {
        // 首屏骨架：头部 + 8 行歌曲占位，尺寸与真实列表一致，数据到达不跳动
        return (
            <View style={globalStyle.fwflex1}>
                <HorizontalSafeAreaView style={globalStyle.fwflex1}>
                    <View style={styles.skeletonMaxWidth}>
                        <SkeletonMusicSheet />
                    </View>
                </HorizontalSafeAreaView>
            </View>
        );
    }

    return (
        <View style={globalStyle.fwflex1}>
            <HorizontalSafeAreaView style={globalStyle.fwflex1}>
                <View style={landscape ? styles.landscapeRow : styles.portraitRow}>
                {landscape ? (
                    <View style={styles.landscapeSide}>
                        <Header
                            loadFullList={loadFullList}
                            variant="column"
                            canStar={canStar}
                            musicSheet={sheetInfo}
                            musicList={musicList}
                        />
                    </View>
                ) : null}
                <View style={landscape ? styles.landscapeList : styles.portraitList}>
                <MusicList
                    showIndex
                    Header={
                        landscape ? undefined : (
                        <View
                            style={[
                                styles.headerWrap,
                                headerMaxWidth ? styles.headerCentered : null,
                                headerMaxWidthStyle,
                            ]}>
                            <Header
                                loadFullList={loadFullList}
                                variant="row"
                                canStar={canStar}
                                musicSheet={sheetInfo}
                                musicList={musicList}
                            />
                        </View>
                        )
                    }
                    onLoadMore={onLoadMore}
                    onRetry={onRetry}
                    state={state}
                    musicList={musicList}
                    highlightMusicItem={highlightMusicItem}
                    onItemPress={handleItemPress}
                    onItemLongPress={() => {
                        // 长按任一曲目直接进批量编辑：多选/排序/删除都在那边，不用先去顶栏找菜单
                        navigate(ROUTE_PATH.MUSIC_LIST_EDITOR, {
                            musicList,
                            musicSheet: {
                                title: sheetInfo?.title,
                            },
                        });
                    }}
                />
                </View>
                </View>
            </HorizontalSafeAreaView>
        </View>
    );
}

const styles = StyleSheet.create({
    // 限宽传入时才居中封顶，未传则铺满
    headerCentered: {
        alignSelf: "center",
    },
    skeletonMaxWidth: {
        flex: 1,
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    headerWrap: {
        width: "100%",
    },
    // 横屏双栏：信息栏固定在左，列表吃剩余宽度
    landscapeRow: {
        flex: 1,
        flexDirection: "row",
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH + 420,
        alignSelf: "center",
        paddingHorizontal: rpx(24),
        paddingTop: rpx(16),
    },
    landscapeSide: {
        width: rpx(520),
        marginRight: rpx(24),
    },
    landscapeList: {
        flex: 1,
        minWidth: 0,
    },
    // 竖屏：多包了一层 View 后必须自己吃满高度，否则 FlashList 高度为 0，整页白板
    portraitRow: { flex: 1 },
    portraitList: { flex: 1, minHeight: 0 },
});
