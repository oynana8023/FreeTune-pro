import AppText from '@ft/base/appText';
import Chip from '@ft/base/chip';
import Empty from '@ft/base/empty';
import Loading from '@ft/base/loading';
import Button from '@ft/base/textButton';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { useSetAtom } from 'jotai';
import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
    addHistory,
    getHistory,
    removeAllHistory,
    removeHistory,
} from '../common/historySearch';
import useSearch from '../hooks/useSearch';
import {
    PageStatus,
    initSearchResults,
    pageStatusAtom,
    queryAtom,
    searchResultsAtom,
} from '../store/atoms';

export default function () {
    const [history, setHistory] = useState<string[] | null>(null);
    const search = useSearch();

    const setQuery = useSetAtom(queryAtom);
    const setPageStatus = useSetAtom(pageStatusAtom);
    const setSearchResultsState = useSetAtom(searchResultsAtom);
    const { t } = useI18N();
    const palette = useConceptPalette();

    useEffect(() => {
        getHistory().then(setHistory);
    }, []);

    return (
        <View style={style.wrapper}>
            {history === null ? (
                <Loading />
            ) : (
                <>
                    <View style={style.header}>
                        <AppText
                            style={{
                                color: palette.text,
                                fontSize: rpx(32),
                                fontWeight: '600',
                            }}
                        >
                            {t('searchPage.history')}
                        </AppText>
                        <Button
                            fontColor="textSecondary"
                            onPress={async () => {
                                await removeAllHistory();
                                getHistory().then(setHistory);
                            }}
                        >
                            {t('common.clear')}
                        </Button>
                    </View>
                    <ScrollView
                        style={style.historyContent}
                        contentContainerStyle={style.historyContentConainer}
                    >
                        {history.length ? (
                            history.map(_ => (
                                <Chip
                                    key={`search-history-${_}`}
                                    containerStyle={[
                                        style.chip,
                                        {
                                            backgroundColor: palette.surface,
                                            borderWidth:
                                                StyleSheet.hairlineWidth,
                                            borderColor: palette.divider,
                                        },
                                    ]}
                                    onClose={async () => {
                                        await removeHistory(_);
                                        getHistory().then(setHistory);
                                    }}
                                    onPress={() => {
                                        setSearchResultsState(
                                            initSearchResults,
                                        );
                                        setPageStatus(PageStatus.SEARCHING);
                                        search(_, 1);
                                        addHistory(_);
                                        setQuery(_);
                                    }}
                                >
                                    {_}
                                </Chip>
                            ))
                        ) : (
                            <Empty />
                        )}
                    </ScrollView>
                </>
            )}
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            width: '100%',
            maxWidth: '100%',
            flexDirection: 'column',
            padding: rpx(24),
            flex: 1,
        },
        header: {
            width: '100%',
            flexDirection: 'row',
            paddingVertical: rpx(28),
            justifyContent: 'space-between',
            alignItems: 'center',
        },
        historyContent: {
            width: '100%',
            flex: 1,
        },
        historyContentConainer: {
            flexDirection: 'row',
            flexWrap: 'wrap',
        },
        chip: {
            flexGrow: 0,
            marginRight: rpx(24),
            marginBottom: rpx(24),
        },
    }),
);
