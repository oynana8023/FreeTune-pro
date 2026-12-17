import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import StatusBar from '@ft/base/statusBar';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import MusicItem from '@ft/components/mediaItem/musicItem';
import MusicBar from '@ft/components/musicBar';
import musicHistory, {
    getHistoryPlayedAt,
    useMusicHistory,
} from '@ft/core/musicHistory';
import useOrientation from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { musicHistorySheetId } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_DUAL_PANE_WIDTH, MUSIC_BAR_RESERVE } from '@ft/tokens/uiTokens';
import rpx from '@ft/utils/rpx';
import { FlashList } from '@shopify/flash-list';
import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import TrackPlayer from '@/compat/trackPlayer';

/** 列表节点：日期分组头 + 歌。FlashList 只吃平铺数组，所以先拍平 */
type IHistoryNode =
    | { type: 'header'; key: string; label: string }
    | { type: 'song'; key: string; item: IMusic.IMusicItem; index: number };

function dayLabel(ts: number, older: string) {
    if (!ts) return older;
    const d = new Date(ts);
    const now = new Date();
    const startOfToday = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
    ).getTime();
    const diffDays = Math.floor(
        (startOfToday -
            new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
            86400000,
    );
    if (diffDays <= 0) return '今天';
    if (diffDays === 1) return '昨天';
    if (d.getFullYear() === now.getFullYear())
        return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
    return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export default function History() {
    const musicHistoryList = useMusicHistory();
    const palette = useConceptPalette();

    const navigate = useNavigate();
    const { t } = useI18N();

    const orientation = useOrientation();
    const landscape = orientation === 'horizontal';
    const [groupIndex, setGroupIndex] = React.useState(0);

    const nodes = useMemo<IHistoryNode[]>(() => {
        // 有时间的按时间倒序，没有时间的（老版本记录）保持原顺序垫底
        const timed: { item: IMusic.IMusicItem; ts: number }[] = [];
        const untimed: IMusic.IMusicItem[] = [];
        musicHistoryList.forEach(item => {
            const ts = getHistoryPlayedAt(item);
            if (ts) {
                timed.push({ item, ts });
            } else {
                untimed.push(item);
            }
        });
        timed.sort((a, b) => b.ts - a.ts);

        const out: IHistoryNode[] = [];
        let lastLabel = '';
        let index = 1;
        const push = (item: IMusic.IMusicItem, label: string) => {
            if (label !== lastLabel) {
                out.push({ type: 'header', key: `h-${label}`, label });
                lastLabel = label;
            }
            out.push({
                type: 'song',
                key: `s-${item.platform}-${item.id}-${index}`,
                item,
                index,
            });
            index += 1;
        };
        timed.forEach(({ item, ts }) => push(item, dayLabel(ts, '更早')));
        untimed.forEach(item => push(item, '更早'));
        return out;
    }, [musicHistoryList]);

    /** 横屏把「日期」抽成左侧导航、右侧只显示当前日期的歌，避免一条长列表横穿屏幕 */
    const groups = useMemo(() => {
        const out: {
            label: string;
            songs: { item: IMusic.IMusicItem; index: number }[];
        }[] = [];
        nodes.forEach(node => {
            if (node.type === 'header') {
                out.push({ label: node.label, songs: [] });
            } else {
                const last = out[out.length - 1];
                last?.songs.push({ item: node.item, index: node.index });
            }
        });
        return out;
    }, [nodes]);
    const activeGroup = groups[Math.min(groupIndex, groups.length - 1)];

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar
                menu={[
                    {
                        icon: 'trash-outline',
                        title: t('history.clearHistory'),
                        onPress() {
                            if (musicHistoryList.length) {
                                musicHistory.clearMusic();
                            }
                        },
                    },
                    {
                        icon: 'pencil-square',
                        title: t('common.edit'),
                        onPress() {
                            navigate(ROUTE_PATH.MUSIC_LIST_EDITOR, {
                                musicList: musicHistoryList,
                                musicSheet: {
                                    id: musicHistorySheetId,
                                    title: t('history.title'),
                                },
                            });
                        },
                    },
                ]}
            >
                {t('history.title')}
            </AppBar>
            {musicHistoryList.length === 0 ? (
                <View style={styles.empty}>
                    <Text
                        style={[
                            styles.emptyText,
                            { color: palette.textTertiary },
                        ]}
                    >
                        {t('history.empty')}
                    </Text>
                </View>
            ) : landscape ? (
                <View style={styles.landscapeRow}>
                    <ScrollView
                        style={styles.groupRail}
                        contentContainerStyle={styles.groupRailContent}
                        showsVerticalScrollIndicator={false}
                    >
                        {groups.map((group, index) => {
                            const active =
                                index ===
                                (activeGroup ? groups.indexOf(activeGroup) : 0);
                            return (
                                <Pressable
                                    hitSlop={8}
                                    key={group.label}
                                    accessibilityRole="button"
                                    accessibilityLabel={group.label}
                                    onPress={() => setGroupIndex(index)}
                                    style={[
                                        styles.groupChip,
                                        {
                                            borderColor: active
                                                ? palette.accent
                                                : palette.divider,
                                            backgroundColor: active
                                                ? palette.accentSoft
                                                : palette.surfaceFuse,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.groupLabel,
                                            {
                                                color: active
                                                    ? palette.accent
                                                    : palette.text,
                                            },
                                        ]}
                                    >
                                        {group.label}
                                    </Text>
                                    <Text
                                        style={[
                                            styles.groupCount,
                                            { color: palette.textTertiary },
                                        ]}
                                    >
                                        {group.songs.length}
                                    </Text>
                                </Pressable>
                            );
                        })}
                    </ScrollView>
                    <FlashList
                        style={styles.historyList}
                        data={activeGroup?.songs ?? []}
                        keyExtractor={row =>
                            `s-${row.item.platform}-${row.item.id}-${row.index}`
                        }
                        contentContainerStyle={styles.listContent}
                        renderItem={({ item: row }) => (
                            <MusicItem
                                musicItem={row.item}
                                index={row.index}
                                onItemPress={music => TrackPlayer.play(music)}
                                musicSheet={
                                    {
                                        id: musicHistorySheetId,
                                        title: t('history.title'),
                                        musicList: musicHistoryList,
                                    } as IMusic.IMusicSheetItem
                                }
                            />
                        )}
                    />
                </View>
            ) : (
                <FlashList
                    data={nodes}
                    keyExtractor={node => node.key}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item: node }) =>
                        node.type === 'header' ? (
                            <View style={styles.header}>
                                <Text
                                    style={[
                                        styles.headerText,
                                        { color: palette.textTertiary },
                                    ]}
                                >
                                    {node.label}
                                </Text>
                            </View>
                        ) : (
                            <MusicItem
                                musicItem={node.item}
                                index={node.index}
                                onItemPress={music => TrackPlayer.play(music)}
                                musicSheet={
                                    {
                                        id: musicHistorySheetId,
                                        title: t('history.title'),
                                        musicList: musicHistoryList,
                                    } as IMusic.IMusicSheetItem
                                }
                            />
                        )
                    }
                />
            )}
            <MusicBar />
        </VerticalSafeAreaView>
    );
}

const styles = StyleSheet.create({
    listContent: {
        paddingBottom: MUSIC_BAR_RESERVE,
    },
    header: {
        paddingHorizontal: rpx(32),
        paddingTop: rpx(24),
        paddingBottom: rpx(8),
    },
    headerText: {
        fontSize: rpx(28),
        fontWeight: '600',
    },
    empty: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingBottom: MUSIC_BAR_RESERVE,
    },
    emptyText: {
        fontSize: rpx(30),
        opacity: 0.8,
    },
    // 横屏：左日期栏 + 右当日歌曲
    landscapeRow: {
        flex: 1,
        flexDirection: 'row',
        width: '100%',
        maxWidth: MAX_DUAL_PANE_WIDTH,
        alignSelf: 'center',
        paddingHorizontal: rpx(24),
        paddingTop: rpx(8),
    },
    groupRail: {
        width: rpx(300),
        marginRight: rpx(24),
    },
    historyList: {
        flex: 1,
        minWidth: 0,
    },
    groupRailContent: {
        paddingBottom: rpx(24),
        rowGap: rpx(12),
    },
    groupChip: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: rpx(20),
        height: rpx(76),
        borderRadius: rpx(18),
        borderWidth: StyleSheet.hairlineWidth,
    },
    groupLabel: {
        fontSize: rpx(26),
        fontWeight: '600',
    },
    groupCount: {
        fontSize: rpx(22),
    },
});
