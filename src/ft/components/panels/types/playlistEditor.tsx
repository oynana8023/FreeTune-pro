/**
 * 歌单集合批量管理（对应上游 PlaylistEditor 的语义）
 *
 * 注意与 `musicListEditor`（歌曲批量编辑）分工：
 * - `musicListEditor`：对「一批歌曲」做下一首/加歌单/下载/删除；
 * - 本面板：对「一批歌单」做取消收藏 / 删除。
 * 两者语义不可混，这是表 B 的 B6 结论。
 */
import { CachesDirectoryPath, writeFile } from '@dr.pogodin/react-native-fs';
import Checkbox from '@ft/base/checkbox';
import ListItem from '@ft/base/listItem';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import PanelBase from '@ft/components/panels/base/panelBase';
import PanelHeader from '@ft/components/panels/base/panelHeader';
import { hidePanel } from '@ft/components/panels/usePanel';
import { useI18N } from '@ft/i18n';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { hapticTap } from '@ft/utils/haptics';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import {
    buildPlaylistSnapshot,
    serializePlaylistSnapshot,
    sheetSelectionKey,
} from '@ft/utils/shareModel';
import Toast from '@ft/utils/toast';
import * as Sharing from 'expo-sharing';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import MusicSheet from '@/compat/musicSheet';

interface IPlaylistEditorProps {
    /** starred = 收藏的插件歌单；local = 本地歌单 */
    scope?: 'starred' | 'local';
    sheets?: IMusic.IMusicSheetItemBase[];
}

export default function PlaylistEditor({
    scope = 'starred',
    sheets,
}: IPlaylistEditorProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();

    /** 「我喜欢」是内置歌单，不参与批量删除 */
    const deletable = useMemo(() => {
        const list = sheets ?? [];
        return scope === 'local'
            ? list.filter(it => it.id !== MusicSheet.defaultSheet.id)
            : list;
    }, [sheets, scope]);

    const [selected, setSelected] = useState<Record<string, boolean>>({});

    const selectedKeys = useMemo(
        () =>
            deletable
                .filter(it => selected[sheetSelectionKey(it)])
                .map(sheetSelectionKey),
        [deletable, selected],
    );
    const allSelected =
        deletable.length > 0 && selectedKeys.length === deletable.length;

    const toggle = (key: string) => {
        hapticTap();
        setSelected(prev => ({ ...prev, [key]: !prev[key] }));
    };

    const toggleAll = () => {
        hapticTap();
        if (allSelected) {
            setSelected({});
            return;
        }
        const next: Record<string, boolean> = {};
        deletable.forEach(it => {
            next[sheetSelectionKey(it)] = true;
        });
        setSelected(next);
    };

    const run = async () => {
        const targets = deletable.filter(it => selected[sheetSelectionKey(it)]);
        if (!targets.length) {
            return;
        }
        let failed = 0;
        for (const sheet of targets) {
            try {
                if (scope === 'starred') {
                    await MusicSheet.unstarMusicSheet(sheet);
                } else {
                    await MusicSheet.removeSheet(sheet.id);
                }
            } catch {
                failed += 1;
            }
        }
        if (failed) {
            Toast.warn(
                t('playlistEditor.partialFailed', { count: String(failed) }),
            );
        } else {
            Toast.success(
                scope === 'starred'
                    ? t('playlistEditor.unstarred', {
                          count: String(targets.length),
                      })
                    : t('playlistEditor.deleted', {
                          count: String(targets.length),
                      }),
            );
        }
        setSelected({});
        hidePanel();
    };

    /** 选中的歌单 → 可交换的 JSON 快照（不含曲目内容，只有身份与标题） */
    const buildSnapshot = () =>
        serializePlaylistSnapshot(
            buildPlaylistSnapshot(
                deletable,
                it => !!selected[sheetSelectionKey(it)],
                new Date().toISOString(),
            ),
        );

    const shareSelected = async () => {
        if (!selectedKeys.length) {
            return;
        }
        try {
            if (!(await Sharing.isAvailableAsync())) {
                Toast.warn(t('sharePoster.shareUnavailable'));
                return;
            }
            const path = `${CachesDirectoryPath}/freetune-playlists-${Date.now()}.json`;
            await writeFile(path, buildSnapshot(), 'utf8');
            await Sharing.shareAsync(`file://${path}`, {
                mimeType: 'application/json',
                dialogTitle: t('playlistEditor.export'),
            });
        } catch (e: unknown) {
            Toast.warn(
                t('sharePoster.failed', {
                    reason: e instanceof Error ? e.message : String(e),
                }),
            );
        }
    };

    const onOk = () => {
        if (!selectedKeys.length) {
            return;
        }
        showDialog('SimpleDialog', {
            title:
                scope === 'starred'
                    ? t('playlistEditor.unstar')
                    : t('playlistEditor.delete'),
            content: t('playlistEditor.confirm', {
                count: String(selectedKeys.length),
            }),
            onOk: run,
        });
    };

    return (
        <PanelBase
            renderBody={() => (
                <>
                    <PanelHeader
                        title={t('playlistEditor.title')}
                        okText={
                            scope === 'starred'
                                ? t('playlistEditor.unstar')
                                : t('playlistEditor.delete')
                        }
                        onOk={onOk}
                    />
                    {deletable.length === 0 ? (
                        <ThemeText style={styles.empty}>
                            {t('playlistEditor.empty')}
                        </ThemeText>
                    ) : (
                        <>
                            <Pressable
                                hitSlop={8}
                                onPress={toggleAll}
                                style={styles.selectAll}
                            >
                                <Checkbox checked={allSelected} />
                                <ThemeText style={styles.selectAllText}>
                                    {allSelected
                                        ? t('common.unselectAll')
                                        : t('common.selectAll')}
                                </ThemeText>
                                <ThemeText
                                    style={[
                                        styles.count,
                                        { color: palette.textTertiary },
                                    ]}
                                >
                                    {t('playlistEditor.selectedCount', {
                                        count: String(selectedKeys.length),
                                        total: String(deletable.length),
                                    })}
                                </ThemeText>
                            </Pressable>
                            <ScrollView style={styles.list}>
                                {deletable.map(sheet => {
                                    const key = `${sheet.platform}@${sheet.id}`;
                                    return (
                                        <Pressable
                                            hitSlop={8}
                                            key={key}
                                            onPress={() => toggle(key)}
                                        >
                                            <ListItem withHorizontalPadding>
                                                <ListItem.ListItemImage
                                                    uri={
                                                        sheet.artwork ??
                                                        sheet.coverImg
                                                    }
                                                    fallbackImg={
                                                        ImgAsset.albumDefault
                                                    }
                                                />
                                                <ListItem.Content
                                                    title={sheet.title ?? ''}
                                                    description={
                                                        sheet.artist ??
                                                        (typeof sheet.worksNum ===
                                                        'number'
                                                            ? t(
                                                                  'playlistEditor.songCount',
                                                                  {
                                                                      count: String(
                                                                          sheet.worksNum,
                                                                      ),
                                                                  },
                                                              )
                                                            : undefined)
                                                    }
                                                />
                                                <Checkbox
                                                    checked={!!selected[key]}
                                                />
                                            </ListItem>
                                        </Pressable>
                                    );
                                })}
                                <View style={styles.bottomSpace} />
                            </ScrollView>
                            <ListItem
                                withHorizontalPadding
                                onPress={shareSelected}
                            >
                                <ListItem.ListItemIcon
                                    width={rpx(48)}
                                    icon="arrow-up-tray"
                                />
                                <ListItem.Content
                                    title={t('playlistEditor.export')}
                                />
                            </ListItem>
                        </>
                    )}
                </>
            )}
        />
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        empty: {
            fontSize: rpx(24),
            paddingVertical: rpx(40),
            textAlign: 'center',
            opacity: 0.6,
        },
        selectAll: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: rpx(32),
            paddingVertical: rpx(18),
        },
        selectAllText: {
            marginLeft: rpx(18),
            fontSize: rpx(26),
        },
        count: {
            marginLeft: 'auto',
            fontSize: rpx(22),
        },
        list: {
            flexGrow: 0,
            flexShrink: 1,
        },
        bottomSpace: {
            height: rpx(24),
        },
    }),
);
