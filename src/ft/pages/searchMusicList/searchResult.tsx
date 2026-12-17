import Empty from '@ft/base/empty';
import MusicItem from '@ft/components/mediaItem/musicItem';
import { useIsWideLayout } from '@ft/hooks/useOrientation';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import { FlashList } from '@shopify/flash-list';
import React from 'react';
import { StyleSheet, View } from 'react-native';

interface ISearchResultProps {
    result: IMusic.IMusicItem[];
    musicSheet?: IMusic.IMusicSheetItem;
}

export default function SearchResult(props: ISearchResultProps) {
    const { result, musicSheet } = props;
    // 宽屏（侧栏模式）下内容列限宽居中：歌曲行拉满整屏会把信息拉得过长
    const isWide = useIsWideLayout();
    return (
        <View style={[styles.container, isWide ? styles.containerWide : null]}>
            <FlashList
                drawDistance={800}
                ListEmptyComponent={<Empty />}
                data={result}
                renderItem={({ item }) => (
                    <MusicItem musicItem={item} musicSheet={musicSheet} />
                )}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        width: '100%',
    },
    containerWide: {
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: 'center',
    },
});
