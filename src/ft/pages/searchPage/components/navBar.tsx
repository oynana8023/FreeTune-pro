import AppBar from '@ft/base/appBar';
import Icon from '@ft/base/icon';
import IconButton from '@ft/base/iconButton';
import Input from '@ft/base/input';
import Button from '@ft/base/textButton';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { iconSizeConst } from '@ft/tokens/uiConst';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Color from 'color';
import { useAtom, useSetAtom } from 'jotai';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { addHistory } from '../common/historySearch';
import useSearch from '../hooks/useSearch';
import {
    PageStatus,
    initSearchResults,
    pageStatusAtom,
    queryAtom,
    searchResultsAtom,
} from '../store/atoms';

export default function NavBar({
    autoFocus = true,
}: {
    /** 外部带关键词自动搜索时关闭，避免 onFocus 把状态打回编辑态导致结果页出不来 */
    autoFocus?: boolean;
}) {
    const search = useSearch();
    const [query, setQuery] = useAtom(queryAtom);
    const setPageStatus = useSetAtom(pageStatusAtom);
    const palette = useConceptPalette();
    const setSearchResultsState = useSetAtom(searchResultsAtom);
    const { t } = useI18N();

    const onSearchSubmit = async () => {
        if (query === '') {
            return;
        }
        setSearchResultsState(initSearchResults);
        setPageStatus(prev =>
            prev === PageStatus.EDITING ? PageStatus.SEARCHING : prev,
        );
        await search(query, 1);
        await addHistory(query);
    };

    const hintTextColor = Color(palette.text).alpha(0.6).toString();

    return (
        <AppBar containerStyle={style.appbar} contentStyle={style.appbar}>
            <View style={style.searchBarContainer}>
                <Icon
                    name="magnifying-glass"
                    color={hintTextColor}
                    size={iconSizeConst.small}
                    style={style.magnify}
                />
                <Input
                    autoFocus={autoFocus}
                    style={[
                        style.searchBar,
                        {
                            color: palette.text,
                            backgroundColor: palette.surfaceGlass,
                            borderWidth: StyleSheet.hairlineWidth,
                            borderColor: palette.divider,
                        },
                    ]}
                    accessible
                    accessibilityLabel={t('searchPage.searchLabel.a11y')}
                    accessibilityHint={t('searchPage.searchPlaceHolder')}
                    onFocus={() => {
                        setPageStatus(PageStatus.EDITING);
                    }}
                    placeholderTextColor={hintTextColor}
                    placeholder={t('searchPage.searchPlaceHolder')}
                    onSubmitEditing={onSearchSubmit}
                    onChangeText={_ => {
                        if (_ === '') {
                            setPageStatus(PageStatus.EDITING);
                        }
                        setQuery(_);
                    }}
                    value={query}
                />
                {query.length ? (
                    <IconButton
                        style={style.close}
                        sizeType="light"
                        onPress={() => {
                            setQuery('');
                            setPageStatus(PageStatus.EDITING);
                        }}
                        color={hintTextColor}
                        name="x-mark"
                    />
                ) : null}
            </View>
            <Button
                style={[style.button]}
                hitSlop={0}
                fontColor={'appBarText'}
                onPress={onSearchSubmit}
            >
                {t('common.search')}
            </Button>
        </AppBar>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        appbar: {
            paddingRight: 0,
        },
        button: {
            paddingHorizontal: rpx(24),
            height: '100%',
            justifyContent: 'center',
            flexDirection: 'row',
            alignItems: 'center',
        },
        searchBarContainer: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
        },
        searchBar: {
            minWidth: rpx(375),
            flex: 1,
            paddingHorizontal: rpx(64),
            borderRadius: rpx(64),
            height: rpx(64),
            maxHeight: rpx(64),
            alignItems: 'center',
        },
        magnify: {
            position: 'absolute',
            left: rpx(16),
            zIndex: 100,
        },
        close: {
            position: 'absolute',
            right: rpx(16),
        },
    }),
);
