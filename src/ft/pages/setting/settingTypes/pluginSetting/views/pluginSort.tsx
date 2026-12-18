import AppBar from '@ft/base/appBar';
import HorizontalSafeAreaView from '@ft/base/horizontalSafeAreaView';
import SortableFlatList from '@ft/base/SortableFlatList';
import ThemeText from '@ft/base/themeText';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useState } from 'react';
import { StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';

import PluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import type { ILegacyPlugin } from '@ft/core/legacyPlugin';

const ITEM_HEIGHT = rpx(96);
const marginTop = rpx(188) + (StatusBar.currentHeight ?? 0);

export default function PluginSort() {
    const plugins = useSortedPlugins();
    const [sortingPlugins, setSortingPlugins] = useState<ILegacyPlugin[]>([
        ...plugins,
    ]);

    const palette = useConceptPalette();
    const { t } = useI18N();

    function renderSortingItem({ item }: { item: ILegacyPlugin }) {
        return (
            <View style={style.sortItem}>
                <ThemeText>{item.name}</ThemeText>
            </View>
        );
    }
    return (
        <>
            <AppBar>{t('pluginSetting.menu.sort')}</AppBar>
            <HorizontalSafeAreaView style={style.sortWrapper}>
                <>
                    <ThemeText fontWeight="bold">
                        {t('pluginSetting.menu.sort')}
                    </ThemeText>
                    <TouchableOpacity
                        onPress={async () => {
                            PluginManager.setPluginOrder(sortingPlugins);
                            Toast.success(t('toast.saveSuccess'));
                        }}
                    >
                        <ThemeText>{t('common.done')}</ThemeText>
                    </TouchableOpacity>
                </>
            </HorizontalSafeAreaView>
            <HorizontalSafeAreaView style={globalStyle.flex1}>
                <SortableFlatList
                    data={sortingPlugins}
                    activeBackgroundColor={palette.surfaceMuted}
                    marginTop={marginTop}
                    renderItem={renderSortingItem}
                    itemHeight={ITEM_HEIGHT}
                    itemJustifyContent={'space-between'}
                    onSortEnd={data => {
                        setSortingPlugins(data);
                    }}
                />
            </HorizontalSafeAreaView>
        </>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        sortWrapper: {
            marginHorizontal: rpx(24),
            marginTop: rpx(36),
            justifyContent: 'space-between',
            height: rpx(64),
            alignItems: 'center',
            flexDirection: 'row',
        },
        sortItem: {
            height: ITEM_HEIGHT,
            width: rpx(500),
            paddingLeft: rpx(24),
            justifyContent: 'center',
        },
    }),
);
