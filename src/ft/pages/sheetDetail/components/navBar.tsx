import AppBar from '@ft/base/appBar';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { showPanel } from '@ft/components/panels/usePanel';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useParams } from '@ft/router';
import { SortType } from '@ft/tokens/commonConst';
import { default as Toast, default as toast } from '@ft/utils/toast';
import { useNavigation } from '@react-navigation/native';
import React from 'react';

import MusicSheet, { useSheetItem } from '@/compat/musicSheet';

export default function () {
    const navigation = useNavigation<any>();
    const { id = 'favorite' } = useParams<'local-sheet-detail'>();
    const musicSheet = useSheetItem(id);
    const { t } = useI18N();

    // 歌单摘要尚未就绪时不渲染菜单（避免给面板传半成品对象）
    if (!musicSheet) {
        return null;
    }

    return (
        <>
            <AppBar
                menu={[
                    {
                        icon: 'pencil-outline',
                        title: t('sheetDetail.editSheetInfo'),
                        // 「喜欢」不是普通歌单，没有名字/封面可改
                        show: id !== 'favorite',
                        onPress() {
                            showPanel('EditMusicSheetInfo', {
                                musicSheet: musicSheet,
                            });
                        },
                    },
                    {
                        icon: 'pencil-square',
                        title: t('sheetDetail.batchEditMusic'),
                        onPress() {
                            navigation.navigate(ROUTE_PATH.MUSIC_LIST_EDITOR, {
                                musicList: musicSheet.musicList,
                                musicSheet: musicSheet,
                            });
                        },
                    },
                    {
                        icon: 'sort-outline',
                        title: t('sheetDetail.sortMusic'),
                        onPress() {
                            showDialog('RadioDialog', {
                                content: [
                                    {
                                        value: SortType.Title,
                                        label: t(
                                            'sheetDetail.sortMusicOption.byTitle',
                                        ),
                                    },
                                    {
                                        value: SortType.Artist,
                                        label: t(
                                            'sheetDetail.sortMusicOption.byArtist',
                                        ),
                                    },
                                    {
                                        value: SortType.Album,
                                        label: t(
                                            'sheetDetail.sortMusicOption.byAlbum',
                                        ),
                                    },
                                    {
                                        value: SortType.Newest,
                                        label: t(
                                            'sheetDetail.sortMusicOption.newest',
                                        ),
                                    },
                                    {
                                        value: SortType.Oldest,
                                        label: t(
                                            'sheetDetail.sortMusicOption.oldest',
                                        ),
                                    },
                                ],
                                defaultSelected:
                                    MusicSheet.getSheetMeta(id, 'sort') ||
                                    SortType.None,
                                title: t('sheetDetail.sortMusic'),
                                async onOk(value: string | number) {
                                    await MusicSheet.setSortType(
                                        id,
                                        value as SortType,
                                    );
                                    toast.success(
                                        t('toast.sortHasBeenUpdated'),
                                    );
                                },
                            });
                        },
                    },
                    {
                        icon: 'album-outline',
                        title: t('panel.musicItemOptions.sharePoster'),
                        show: !!musicSheet,
                        onPress() {
                            navigation.navigate(ROUTE_PATH.POSTER_EDITOR, {
                                musicSheet,
                            });
                        },
                    },
                    {
                        icon: 'trash-outline',
                        title: t('sheetDetail.deleteSheet'),
                        show: id !== 'favorite',
                        onPress() {
                            showDialog('SimpleDialog', {
                                title: t('sheetDetail.deleteSheet'),
                                content: t('sheetDetail.deleteSheetContent', {
                                    name: musicSheet.title,
                                }),
                                onOk: async () => {
                                    await MusicSheet.removeSheet(id);
                                    Toast.success(t('toast.deleteSuccess'));
                                    navigation.goBack();
                                },
                            });
                        },
                    },
                ]}
                actions={[
                    {
                        icon: 'magnifying-glass',
                        onPress() {
                            navigation.navigate(ROUTE_PATH.SEARCH_MUSIC_LIST, {
                                musicList: musicSheet?.musicList,
                                musicSheet: musicSheet,
                            });
                        },
                    },
                ]}
            >
                {/* 默认歌单就是「喜欢」：标题按页面语义显示「喜欢」，不再显示泛义的「歌单」 */}
                {id === 'favorite'
                    ? t('mine.quickFavorite')
                    : musicSheet.title || t('common.sheet')}
            </AppBar>
        </>
    );
}
