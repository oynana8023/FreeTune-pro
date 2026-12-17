import HorizontalSafeAreaView from '@ft/base/horizontalSafeAreaView';
import Button from '@ft/base/textButton';
import LocalMusicSheet from '@ft/core/localMusicSheet';
import musicHistory from '@ft/core/musicHistory';
import { useIsWideLayout } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { useParams } from '@ft/router';
import { localMusicSheetId, musicHistorySheetId } from '@ft/tokens/commonConst';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import { useAtom } from 'jotai';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import MusicSheet from '@/compat/musicSheet';

import { editingMusicListAtom, musicListChangedAtom } from '../store/atom';

import MusicList from './musicList';

export default function Body() {
    const { musicSheet } = useParams<'music-list-editor'>();

    const { t } = useI18N();
    const [editingMusicList, setEditingMusicList] =
        useAtom(editingMusicListAtom);
    const [musicListChanged, setMusicListChanged] =
        useAtom(musicListChangedAtom);
    const selectedItems = useMemo(
        () => editingMusicList.filter(_ => _.checked),
        [editingMusicList],
    );
    // 宽屏（侧栏模式）下顶栏与列表同列限宽居中，避免按钮贴边、列表居中错位
    const isWide = useIsWideLayout();
    return (
        <HorizontalSafeAreaView style={globalStyle.flex1}>
            <View style={[styles.column, isWide ? styles.columnWide : null]}>
                <View style={style.header}>
                    <Button
                        onPress={() => {
                            if (
                                selectedItems.length !==
                                    editingMusicList.length &&
                                editingMusicList.length
                            ) {
                                setEditingMusicList(
                                    editingMusicList.map(_ => ({
                                        musicItem: _.musicItem,
                                        checked: true,
                                    })),
                                );
                            } else {
                                setEditingMusicList(
                                    editingMusicList.map(_ => ({
                                        musicItem: _.musicItem,
                                        checked: false,
                                    })),
                                );
                            }
                        }}
                    >
                        {`${
                            selectedItems.length !== editingMusicList.length &&
                            editingMusicList.length
                                ? t('common.selectAll')
                                : t('common.unselectAll')
                        } (${t('musicListEditor.selectMusicCount', {
                            count: selectedItems.length,
                        })})`}
                    </Button>
                    <Button
                        fontColor={
                            musicListChanged && musicSheet?.id
                                ? 'primary'
                                : 'textSecondary'
                        }
                        onPress={async () => {
                            if (musicListChanged && musicSheet?.id) {
                                if (musicSheet.id === localMusicSheetId) {
                                    await LocalMusicSheet.updateMusicList(
                                        editingMusicList.map(_ => _.musicItem),
                                    );
                                } else if (
                                    musicSheet.id === musicHistorySheetId
                                ) {
                                    await musicHistory.setHistory(
                                        editingMusicList.map(_ => _.musicItem),
                                    );
                                } else {
                                    await MusicSheet.manualSort(
                                        musicSheet.id,
                                        editingMusicList.map(_ => _.musicItem),
                                    );
                                }

                                Toast.success(t('toast.saveSuccess'));
                                setMusicListChanged(false);
                            }
                        }}
                    >
                        {t('common.save')}
                    </Button>
                </View>
                <MusicList />
            </View>
        </HorizontalSafeAreaView>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        header: {
            flexDirection: 'row',
            height: rpx(88),
            paddingHorizontal: rpx(24),
            alignItems: 'center',
            justifyContent: 'space-between',
        },
    }),
);

const styles = StyleSheet.create({
    column: {
        flex: 1,
        width: '100%',
    },
    columnWide: {
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: 'center',
    },
});
