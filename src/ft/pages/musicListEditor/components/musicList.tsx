import CheckBox from '@ft/base/checkbox';
import Empty from '@ft/base/empty';
import SortableFlatList from '@ft/base/SortableFlatList';
import MusicItem from '@ft/components/mediaItem/musicItem';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { produce } from '@ft/utils/immutable';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { useAtom, useSetAtom } from 'jotai';
import React, { memo, useCallback } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';

import {
    IEditorMusicItem,
    editingMusicListAtom,
    musicListChangedAtom,
} from '../store/atom';

const ITEM_HEIGHT = rpx(120);

interface IMusicEditorItemProps {
    index: number;
    editorMusicItem: IEditorMusicItem;
}
function MusicEditorItemInner(props: IMusicEditorItemProps) {
    const { index, editorMusicItem } = props;
    const setEditingMusicList = useSetAtom(editingMusicListAtom);

    const onPress = useCallback(() => {
        setEditingMusicList(
            produce(draft => {
                const target = draft[index];
                if (target) {
                    target.checked = !target.checked;
                }
            }),
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 引用恒定（setter/动画值），写进依赖只会多渲染
    }, [index]);

    return (
        <MusicItem
            musicItem={editorMusicItem.musicItem}
            left={() => (
                <View style={style.checkBox}>
                    <CheckBox checked={editorMusicItem.checked} />
                </View>
            )}
            showMoreIcon={false}
            itemPaddingRight={rpx(100)}
            onItemPress={onPress}
        />
    );
}

const MusicEditorItem = memo(
    MusicEditorItemInner,
    (prev, curr) =>
        prev.editorMusicItem === curr.editorMusicItem &&
        prev.index === curr.index,
);

/** 音乐列表 */
const marginTop = rpx(88) * 2 + (StatusBar.currentHeight ?? 0);
export default function MusicList() {
    const [editingMusicList, setEditingMusicList] =
        useAtom(editingMusicListAtom);
    const setMusicListChanged = useSetAtom(musicListChangedAtom);

    const renderItem = useCallback(
        ({ index, item }: { index?: number; item: IEditorMusicItem }) => {
            return <MusicEditorItem editorMusicItem={item} index={index!} />;
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游刻意用该值触发重算，删除会改变刷新时机
        [editingMusicList],
    );
    const palette = useConceptPalette();

    return editingMusicList?.length ? (
        <View style={styles.container}>
            <SortableFlatList
                activeBackgroundColor={palette.surfaceMuted}
                marginTop={marginTop}
                data={editingMusicList}
                renderItem={renderItem}
                itemHeight={ITEM_HEIGHT}
                onSortEnd={newData => {
                    setEditingMusicList(newData);
                    setMusicListChanged(true);
                }}
            />
        </View>
    ) : (
        <Empty />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        checkBox: {
            height: '100%',
            justifyContent: 'center',
            marginRight: rpx(16),
        },
    }),
);

const styles = StyleSheet.create({
    container: {
        flex: 1,
        width: '100%',
    },
});
