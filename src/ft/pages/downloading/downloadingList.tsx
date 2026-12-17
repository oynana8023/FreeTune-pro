/**
 * 下载管理（1.0.4.0 升级版）
 *
 * 数据全部来自 core/download：活动任务按「进行中 / 排队中 / 失败」三个筛选面读取，
 * 「已完成」来自已下载库。暂停/继续/取消/重试都是引擎命令，UI 只发指令不改状态，
 * 避免出现「界面说停了、原生还在传」的分叉。
 */
import Icon from '@ft/base/icon';
import ListItem from '@ft/base/listItem';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from '@ft/tokens/uiTokens';
import { sizeFormatter } from '@ft/utils/fileUtils';
import { hapticTap } from '@ft/utils/haptics';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { FlashList } from '@shopify/flash-list';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useCurrentMusic } from '@/compat/trackPlayer';
import {
    download,
    useDownloadedList,
    useDownloadPendingPhase,
    useDownloadProgress,
    useDownloadSummary,
    useDownloadTasks,
} from '@/core/download';

import type {
    DownloadFailureReason,
    ActiveDownloadState,
    DownloadSummary,
} from '@/core/download';
import type { DeepReadonly, MusicItem } from '@/types';
import type { ILanguageData } from '@ft/types/core/i18n';

type TabKey = 'inProgress' | 'queued' | 'failed' | 'completed';

function useTabMeta(summary: DownloadSummary, completedCount: number) {
    const { t } = useI18N();
    return useMemo(
        () => [
            {
                key: 'inProgress' as TabKey,
                label: t('downloading.tab.inProgress'),
                count: summary.inProgress,
            },
            {
                key: 'queued' as TabKey,
                label: t('downloading.tab.queued'),
                count: summary.queued,
            },
            {
                key: 'failed' as TabKey,
                label: t('downloading.tab.failed'),
                count: summary.failed,
            },
            {
                key: 'completed' as TabKey,
                label: t('downloading.tab.completed'),
                count: completedCount,
            },
        ],
        [summary.inProgress, summary.queued, summary.failed, completedCount, t],
    );
}

function ProgressBar({ percent }: { percent: number }) {
    const palette = useConceptPalette();
    return (
        <View
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
            style={[styles.track, { backgroundColor: palette.divider }]}
        >
            <View
                style={[
                    styles.fill,
                    {
                        width: `${Math.max(2, Math.min(100, percent))}%`,
                        backgroundColor: palette.accent,
                    },
                ]}
            />
        </View>
    );
}

function RowAction({
    label,
    onPress,
    dimmed,
}: {
    label: string;
    onPress: () => void;
    dimmed?: boolean;
}) {
    const palette = useConceptPalette();
    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={8}
            onPress={() => {
                hapticTap();
                onPress();
            }}
            style={({ pressed }) => [
                styles.actionBtn,
                { opacity: pressed ? 0.6 : 1 },
            ]}
        >
            <ThemeText
                fontSize="description"
                style={{
                    color: dimmed ? palette.textSecondary : palette.accent,
                }}
            >
                {label}
            </ThemeText>
        </Pressable>
    );
}

function failureText(
    reason: DownloadFailureReason | undefined,
    t: (key: keyof ILanguageData) => string,
) {
    switch (reason) {
        case 'network':
            return t('downloading.failure.network');
        case 'server':
            return t('downloading.failure.server');
        case 'sourceUnavailable':
            return t('downloading.failure.sourceUnavailable');
        case 'diskFull':
            return t('downloading.failure.diskFull');
        case 'permission':
            return t('downloading.failure.permission');
        default:
            return t('downloading.failure.unknown');
    }
}

function ActiveRow({
    item,
    state,
    mediaKey,
    failure,
}: {
    item: DeepReadonly<MusicItem>;
    state: ActiveDownloadState;
    mediaKey: string;
    failure?: DownloadFailureReason;
}) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const progress = useDownloadProgress(mediaKey);
    const phase = useDownloadPendingPhase(mediaKey, state);

    const ref = useMemo(
        () => ({ platform: item.platform, id: item.id }),
        [item.platform, item.id],
    );

    let description: string;
    if (state === 'downloading') {
        const done =
            progress && progress.downloadedBytes >= 0
                ? sizeFormatter(progress.downloadedBytes)
                : '-';
        const total =
            progress && progress.totalBytes > 0
                ? sizeFormatter(progress.totalBytes)
                : '-';
        description = t('downloading.downloadStatus.downloadProgress', {
            progress: done,
            totalSize: total,
        });
    } else if (state === 'paused') {
        description = t('downloading.status.paused');
    } else if (state === 'failed') {
        description = failureText(failure, t as never);
    } else if (phase === 'resolvingSource') {
        description = t('downloading.pendingPhase.resolvingSource');
    } else if (phase === 'waitingWifi') {
        description = t('downloading.pendingPhase.waitingWifi');
    } else if (phase === 'waitingInterval') {
        description = t('downloading.pendingPhase.waitingInterval');
    } else {
        description = t('downloading.pendingPhase.queued');
    }

    const percent =
        progress && progress.totalBytes > 0
            ? (progress.downloadedBytes / progress.totalBytes) * 100
            : 0;

    const subLine = `${item.artist ? `${item.artist} · ` : ''}${description}`;

    return (
        <View style={styles.row}>
            <ListItem withHorizontalPadding>
                <ListItem.Content
                    title={item.title ?? t('common.unknownName')}
                    description={subLine}
                />
                <View style={styles.actions}>
                    {state === 'downloading' || state === 'pending' ? (
                        <RowAction
                            label={t('downloading.pause')}
                            onPress={() => download.pause(ref)}
                        />
                    ) : null}
                    {state === 'paused' || state === 'failed' ? (
                        <RowAction
                            label={
                                state === 'failed'
                                    ? t('common.retry')
                                    : t('downloading.resume')
                            }
                            onPress={() => {
                                if (state === 'failed') {
                                    download.retry(ref);
                                } else {
                                    download.resume(ref);
                                }
                            }}
                        />
                    ) : null}
                    <RowAction
                        label={
                            state === 'failed'
                                ? t('common.delete')
                                : t('downloading.cancel')
                        }
                        dimmed
                        onPress={() => {
                            if (state === 'failed') {
                                download.cancel(ref);
                                return;
                            }
                            showDialog('SimpleDialog', {
                                title: t('downloading.cancel'),
                                content: t('downloading.cancelConfirm'),
                                onOk: () => download.cancel(ref),
                            });
                        }}
                    />
                </View>
            </ListItem>
            {state === 'downloading' || state === 'paused' ? (
                <View style={styles.progressWrap}>
                    <ProgressBar percent={percent} />
                </View>
            ) : null}
            <View
                style={[
                    styles.rowDivider,
                    { backgroundColor: palette.divider },
                ]}
            />
        </View>
    );
}

function CompletedRow({ item }: { item: DeepReadonly<MusicItem> }) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const ref = useMemo(
        () => ({ platform: item.platform, id: item.id }),
        [item.platform, item.id],
    );

    return (
        <View style={styles.row}>
            <ListItem withHorizontalPadding>
                <ListItem.Content
                    title={item.title ?? t('common.unknownName')}
                    description={item.artist ?? ''}
                />
                <View style={styles.actions}>
                    <RowAction
                        label={t('downloading.removeRecord')}
                        dimmed
                        onPress={() => {
                            download.forgetDownload(ref);
                        }}
                    />
                </View>
            </ListItem>
            <View
                style={[
                    styles.rowDivider,
                    { backgroundColor: palette.divider },
                ]}
            />
        </View>
    );
}

export default function DownloadingList() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const [tab, setTab] = useState<TabKey>('inProgress');

    // 有当前曲才需要给底部播放条让位（没歌时 MusicBar 不渲染）
    const currentMusic = useCurrentMusic();

    const summary = useDownloadSummary();
    const downloaded = useDownloadedList();
    const tabs = useTabMeta(summary, downloaded.length);

    // hook 不能条件调用：三个筛选面各订阅一次，只渲染当前面
    const inProgress = useDownloadTasks('inProgress');
    const queued = useDownloadTasks('queued');
    const failed = useDownloadTasks('failed');

    const activeData =
        tab === 'inProgress'
            ? inProgress
            : tab === 'queued'
            ? queued
            : tab === 'failed'
            ? failed
            : [];

    const isEmpty =
        tab === 'completed' ? downloaded.length === 0 : activeData.length === 0;

    const showPauseAll = summary.downloading > 0;
    const showResumeAll = !showPauseAll && summary.paused > 0;

    return (
        <View style={style.wrapper}>
            <View style={styles.tabRow}>
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.tabScroll}
                >
                    {tabs.map(item => {
                        const selected = tab === item.key;
                        return (
                            <Pressable
                                hitSlop={8}
                                key={item.key}
                                accessibilityRole="tab"
                                accessibilityState={{ selected }}
                                accessibilityLabel={`${item.label} ${item.count}`}
                                onPress={() => {
                                    hapticTap();
                                    setTab(item.key);
                                }}
                                style={[
                                    styles.tabChip,
                                    {
                                        backgroundColor: selected
                                            ? palette.accent
                                            : palette.accentSoft,
                                        borderColor: palette.accent,
                                    },
                                ]}
                            >
                                <ThemeText
                                    style={{
                                        fontSize: rpx(24),
                                        color: selected
                                            ? palette.onAccent
                                            : palette.text,
                                    }}
                                >
                                    {`${item.label}${
                                        item.count > 0 ? ` ${item.count}` : ''
                                    }`}
                                </ThemeText>
                            </Pressable>
                        );
                    })}
                </ScrollView>
                {tab !== 'completed' && (showPauseAll || showResumeAll) ? (
                    <Pressable
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={
                            showPauseAll
                                ? t('downloading.pauseAll')
                                : t('downloading.resumeAll')
                        }
                        onPress={() => {
                            hapticTap();
                            if (showPauseAll) {
                                download.pauseAll();
                            } else {
                                download.resumeAll();
                            }
                        }}
                        style={styles.headerAction}
                    >
                        <Icon
                            name={showPauseAll ? 'pause' : 'motion-play'}
                            size={rpx(30)}
                            color={palette.accent}
                        />
                        <ThemeText
                            style={[
                                styles.headerActionText,
                                { color: palette.accent },
                            ]}
                        >
                            {showPauseAll
                                ? t('downloading.pauseAll')
                                : t('downloading.resumeAll')}
                        </ThemeText>
                    </Pressable>
                ) : null}
            </View>

            {isEmpty ? (
                <View style={styles.emptyBox}>
                    <Icon
                        name="arrow-down-tray"
                        size={rpx(56)}
                        color={palette.textTertiary}
                    />
                    <ThemeText
                        style={[
                            styles.emptyText,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {t('downloading.empty')}
                    </ThemeText>
                </View>
            ) : tab === 'completed' ? (
                <FlashList
                    drawDistance={800}
                    style={style.list}
                    contentContainerStyle={
                        currentMusic
                            ? styles.listContent
                            : styles.listContentNoBar
                    }
                    data={downloaded}
                    keyExtractor={entry => `done-${entry.mediaKey}`}
                    renderItem={({ item }) => <CompletedRow item={item.item} />}
                />
            ) : (
                <FlashList
                    style={style.list}
                    contentContainerStyle={
                        currentMusic
                            ? styles.listContent
                            : styles.listContentNoBar
                    }
                    data={activeData}
                    keyExtractor={record => `dl-${record.mediaKey}`}
                    renderItem={({ item }) => (
                        <ActiveRow
                            item={item.item}
                            state={item.state}
                            mediaKey={item.mediaKey}
                            failure={item.failure}
                        />
                    )}
                />
            )}
            {tab !== 'completed' && activeData.length > 0 ? (
                <Pressable
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('downloading.cancelAll')}
                    onPress={() => {
                        hapticTap();
                        showDialog('SimpleDialog', {
                            title: t('downloading.cancelAll'),
                            content: t('downloading.cancelAllConfirm'),
                            onOk: () => download.cancelAll(),
                        });
                    }}
                    style={styles.footerAction}
                >
                    <ThemeText
                        style={{
                            fontSize: rpx(24),
                            color: palette.textSecondary,
                        }}
                    >
                        {t('downloading.cancelAll')}
                    </ThemeText>
                </Pressable>
            ) : null}
        </View>
    );
}

const style = StyleSheet.create({
    wrapper: {
        width: '100%',
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: 'center',
        flex: 1,
    },
    list: {
        flexGrow: 0,
        flex: 1,
    },
});

const styles = responsiveStyles(() =>
    StyleSheet.create({
        tabRow: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingRight: rpx(24),
        },
        tabScroll: {
            paddingHorizontal: rpx(24),
            paddingVertical: rpx(16),
            gap: rpx(12),
            alignItems: 'center',
        },
        tabChip: {
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(10),
            borderRadius: rpx(24),
            borderWidth: rpx(2),
        },
        headerAction: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: rpx(8),
        },
        headerActionText: {
            fontSize: rpx(24),
            marginLeft: rpx(6),
        },
        row: {
            width: '100%',
        },
        rowDivider: {
            height: StyleSheet.hairlineWidth,
            marginLeft: rpx(24),
        },
        actions: {
            flexDirection: 'row',
            alignItems: 'center',
            flexShrink: 0,
        },
        actionBtn: {
            paddingHorizontal: rpx(12),
            paddingVertical: rpx(8),
            marginLeft: rpx(4),
        },
        progressWrap: {
            paddingHorizontal: rpx(24),
            paddingBottom: rpx(12),
            marginTop: rpx(-4),
        },
        track: {
            height: rpx(6),
            borderRadius: rpx(3),
            overflow: 'hidden',
        },
        fill: {
            height: '100%',
            borderRadius: rpx(3),
        },
        listContent: {
            // 底部播放条悬浮在列表之上：给最后一条下载记录留出滚出胶囊的空间
            paddingBottom: rpx(MUSIC_BAR_RESERVE),
        },
        listContentNoBar: {
            paddingBottom: rpx(12),
        },
        emptyBox: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingBottom: rpx(80),
        },
        emptyText: {
            marginTop: rpx(16),
            fontSize: rpx(26),
        },
        footerAction: {
            alignSelf: 'center',
            paddingVertical: rpx(16),
            paddingHorizontal: rpx(24),
        },
    }),
);
