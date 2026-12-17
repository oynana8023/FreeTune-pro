import AppBar from '@ft/base/appBar';
import Empty from '@ft/base/empty';
import Fab from '@ft/base/fab';
import HorizontalSafeAreaView from '@ft/base/horizontalSafeAreaView';
import ListItem from '@ft/base/listItem';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { useI18N } from '@ft/i18n';
import globalStyle from '@ft/tokens/globalStyle';
import Clipboard from '@ft/utils/clipboard';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';
import { FlatList } from 'react-native-gesture-handler';

import Config, { useAppConfig } from '@/compat/appConfig';
import {
    repoResolveError,
    resolveRepoManifestUrl,
} from '@/ft/extensions/registry';

interface ISubscribeItem {
    name: string;
    url: string;
}

const ITEM_HEIGHT = rpx(108);

export default function PluginSubscribe() {
    const urls = useAppConfig('plugin.subscribeUrl') ?? '';
    const [subscribes, setSubscribes] = useState<Array<ISubscribeItem>>([]);

    const { t } = useI18N();

    useEffect(() => {
        try {
            const parsed = JSON.parse(urls);
            if (Array.isArray(parsed)) {
                setSubscribes(parsed);
            } else {
                throw new Error();
            }
        } catch {
            if (urls.length) {
                setSubscribes([
                    {
                        name: t('common.default'),
                        url: urls,
                    },
                ]);
            } else {
                setSubscribes([]);
            }
        }
        // 只在 urls 变化时重建：把 t 放进依赖会在切换语言时重置用户已编辑的订阅列表
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [urls]);

    const onSubmit = async (
        subscribeItem: ISubscribeItem,
        hideDialog: () => void,
        editingIndex?: number,
    ) => {
        // 仓库首页地址（gitee/github）先归一成 raw 清单地址，用户只管贴仓库
        const isRepoHome =
            /gitee\.com|github\.com/i.test(subscribeItem.url) &&
            !/\.(js|json)([?#]|$)/i.test(subscribeItem.url);
        let url = subscribeItem.url.trim();
        if (isRepoHome) {
            const resolved = await resolveRepoManifestUrl(url);
            if (!resolved) {
                Toast.warn(
                    `${t('toast.subscriptionInvalid')}${
                        repoResolveError ? ` · ${repoResolveError}` : ''
                    }`,
                );
                return;
            }
            url = resolved;
        }
        if (url.endsWith('.js') || url.endsWith('.json')) {
            subscribeItem = { ...subscribeItem, url };
            if (editingIndex !== undefined) {
                Config.setConfig(
                    'plugin.subscribeUrl',
                    JSON.stringify([
                        ...subscribes.slice(0, editingIndex),
                        subscribeItem,
                        ...subscribes.slice(editingIndex + 1),
                    ]),
                );
            } else {
                Config.setConfig(
                    'plugin.subscribeUrl',
                    JSON.stringify([...subscribes, subscribeItem]),
                );
            }
            hideDialog();
        } else {
            Toast.warn(t('toast.subscriptionHaveToEndWithJs'));
        }
    };

    return (
        <>
            <AppBar>{t('pluginSetting.menu.subscriptionSetting')}</AppBar>
            <HorizontalSafeAreaView style={globalStyle.flex1}>
                <FlatList
                    style={style.listWrapper}
                    ListEmptyComponent={Empty}
                    data={subscribes}
                    renderItem={({ item, index }) => {
                        return (
                            <ListItem
                                withHorizontalPadding
                                onPress={() => {
                                    showDialog('SubscribePluginDialog', {
                                        subscribeItem: item,
                                        onSubmit,
                                        editingIndex: index,
                                        onDelete(
                                            editingIndex: number,
                                            hideDialog: () => void,
                                        ) {
                                            Config.setConfig(
                                                'plugin.subscribeUrl',
                                                JSON.stringify([
                                                    ...subscribes.slice(
                                                        0,
                                                        editingIndex,
                                                    ),
                                                    ...subscribes.slice(
                                                        editingIndex + 1,
                                                    ),
                                                ]),
                                            );
                                            hideDialog();
                                            Toast.success(
                                                t('toast.deleteSuccess'),
                                            );
                                        },
                                    });
                                }}
                            >
                                <ListItem.Content
                                    title={item.name}
                                    description={item.url}
                                />
                                <ListItem.ListItemIcon
                                    icon="share"
                                    position="right"
                                    onPress={() => {
                                        Clipboard.setString(item.url);
                                        Toast.success(
                                            t('toast.copiedToClipboard'),
                                        );
                                    }}
                                />
                            </ListItem>
                        );
                    }}
                    getItemLayout={(_, index) => ({
                        length: ITEM_HEIGHT,
                        offset: ITEM_HEIGHT * index,
                        index,
                    })}
                />
            </HorizontalSafeAreaView>
            <Fab
                icon="plus"
                accessibilityLabel={t('pluginSetting.subscribe.add')}
                onPress={() => {
                    showDialog('SubscribePluginDialog', {
                        onSubmit,
                    });
                }}
            />
        </>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            width: '100%',
            flex: 1,
        },
        listWrapper: {
            marginTop: rpx(24),
        },
        fab: {
            position: 'absolute',
            right: rpx(36),
            bottom: rpx(36),
        },
    }),
);
