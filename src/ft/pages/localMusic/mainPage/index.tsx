import AppBar from '@ft/base/appBar';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import MusicBar from '@ft/components/musicBar';
import {
    legacyMigrationAtom,
    retryLegacyMigration,
} from '@ft/core/legacyMigration';
import { useLocalLibraryList } from '@ft/core/librarySync';
import LocalMusicSheet, { importProgressAtom } from '@ft/core/localMusicSheet';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { localMusicSheetId } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { hapticTap } from '@ft/utils/haptics';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import { useAtomValue } from 'jotai';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { localMusic } from '@/core/localMusic';

import LocalMusicList from './localMusicList';

type TabKey = 'all' | 'folders' | 'albums' | 'artists';

export default function MainPage() {
    const navigate = useNavigate();
    const { t } = useI18N();
    const palette = useConceptPalette();
    const [tab, setTab] = useState<TabKey>('all');
    const migration = useAtomValue(legacyMigrationAtom);
    // 页面数据源就是 core（唯一真源）；不再往 legacy 镜像，双份存储增长到此为止
    const coreLibrary = useLocalLibraryList();

    const tabs: { key: TabKey; label: string }[] = [
        { key: 'all', label: t('localMusic.tab.all') },
        { key: 'folders', label: t('localMusic.tab.folders') },
        { key: 'albums', label: t('localMusic.tab.albums') },
        { key: 'artists', label: t('localMusic.tab.artists') },
    ];

    return (
        <>
            <AppBar
                withStatusBar
                actions={[
                    {
                        icon: 'magnifying-glass',
                        onPress() {
                            navigate(ROUTE_PATH.SEARCH_MUSIC_LIST, {
                                musicList: coreLibrary,
                            });
                        },
                    },
                ]}
                menu={[
                    {
                        icon: 'magnifying-glass',
                        title: t('localMusic.scanLocalMusic'),
                        async onPress() {
                            navigate(ROUTE_PATH.FILE_SELECTOR, {
                                fileType: 'folder',
                                multi: true,
                                actionText: t('localMusic.beginScan'),
                                async onAction(selectedFiles) {
                                    return new Promise(resolve => {
                                        showDialog('LoadingDialog', {
                                            title: t(
                                                'localMusic.scanLocalMusic',
                                            ),
                                            progressAtom: importProgressAtom,
                                            promise:
                                                LocalMusicSheet.importLocal(
                                                    selectedFiles.map(
                                                        _ => _.path,
                                                    ),
                                                ),
                                            onResolve(
                                                data: any,
                                                hideDialog: () => void,
                                            ) {
                                                Toast.success(
                                                    t('toast.importSuccess'),
                                                );
                                                hideDialog();
                                                resolve(true);
                                            },
                                            onCancel(hideDialog: () => void) {
                                                LocalMusicSheet.cancelImportLocal();
                                                hideDialog();
                                                resolve(false);
                                            },
                                        });
                                    });
                                },
                            });
                        },
                    },
                    {
                        icon: 'arrow-path',
                        title: t('localMusic.autoScan'),
                        async onPress() {
                            // 全库自动扫描走 core 引擎（增量指纹，扫过的歌不会重读标签）
                            const status = await localMusic.checkPermission();
                            if (status !== 'granted') {
                                const asked =
                                    await localMusic.requestPermission();
                                if (asked !== 'granted') {
                                    Toast.warn(
                                        t('localMusic.scanPermissionDenied'),
                                    );
                                    if (asked === 'blocked') {
                                        localMusic.openPermissionSettings();
                                    }
                                    return;
                                }
                            }
                            localMusic.startScan();
                            Toast.success(t('localMusic.scanStarted'));
                        },
                    },
                    {
                        icon: 'pencil-square',
                        title: t('common.batchEdit'),
                        async onPress() {
                            navigate(ROUTE_PATH.MUSIC_LIST_EDITOR, {
                                musicList: coreLibrary,
                                musicSheet: {
                                    id: localMusicSheetId,
                                },
                            });
                        },
                    },
                    {
                        icon: 'arrow-down-tray',
                        title: t('localMusic.downloadList'),
                        async onPress() {
                            navigate(ROUTE_PATH.DOWNLOADING);
                        },
                    },
                ]}
            >
                {t('home.localMusic')}
            </AppBar>
            {/* 旧版本地库并入：后台在扫时给一句进度，失败/有剩余时给可点的入口——
                否则用户只会看到「升级后本地音乐里多了一批歌」，不知道还需要等 */}
            {migration.phase === 'scanning' ||
            migration.phase === 'pending' ||
            migration.phase === 'failed' ? (
                <Pressable
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('localMusic.migratePending', {
                        count: String(migration.dirsLeft),
                    })}
                    onPress={() => {
                        hapticTap();
                        void retryLegacyMigration();
                    }}
                    style={[
                        styles.migrationBanner,
                        { backgroundColor: palette.accentSoft },
                    ]}
                >
                    <ThemeText
                        style={[styles.migrationText, { color: palette.text }]}
                    >
                        {migration.phase === 'scanning'
                            ? t('localMusic.migrating')
                            : t('localMusic.migratePending', {
                                  count: String(migration.dirsLeft),
                              })}
                    </ThemeText>
                </Pressable>
            ) : null}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.tabScroll}
                contentContainerStyle={styles.tabRow}
            >
                {tabs.map(item => {
                    const selected = tab === item.key;
                    return (
                        <Pressable
                            hitSlop={8}
                            key={item.key}
                            accessibilityRole="tab"
                            accessibilityState={{ selected }}
                            accessibilityLabel={item.label}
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
                                {item.label}
                            </ThemeText>
                        </Pressable>
                    );
                })}
            </ScrollView>
            <LocalMusicList view={tab} />
            <MusicBar />
        </>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        tabScroll: {
            flexGrow: 0,
        },
        tabRow: {
            paddingHorizontal: rpx(24),
            paddingBottom: rpx(12),
            gap: rpx(12),
            alignItems: 'center',
        },
        tabChip: {
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(10),
            borderRadius: rpx(24),
            borderWidth: rpx(2),
        },
        // 并入提示条：贴顶、轻量，不抢列表的注意力
        migrationBanner: {
            marginHorizontal: rpx(24),
            marginBottom: rpx(12),
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(14),
            borderRadius: rpx(16),
        },
        migrationText: {
            fontSize: rpx(24),
        },
    }),
);
