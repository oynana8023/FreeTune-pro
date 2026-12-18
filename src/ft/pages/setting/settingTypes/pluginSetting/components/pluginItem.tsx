import { IIconName } from '@ft/base/icon';
import IconButton from '@ft/base/iconButton';
import IconTextButton from '@ft/base/iconTextButton';
import ThemeSwitch from '@ft/base/switch';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { showPanel } from '@ft/components/panels/usePanel';
import { toLegacyPlugin } from '@ft/core/legacyPlugin';
import useRerender from '@ft/hooks/useRerender';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import Clipboard from '@ft/utils/clipboard';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import pluginManager, {
    Plugin,
    usePluginEnabled,
} from '@/compat/pluginManager';
import { EXTENSION_PACKAGES } from '@/ft/extensions/registry';

import type { ILegacyPlugin } from '@ft/core/legacyPlugin';

interface IPluginItemProps {
    plugin: Plugin | ILegacyPlugin;
    /** 在「音源顺序」里的位置（0 起）；-1 表示不显示排序控件 */
    orderIndex?: number;
    orderTotal?: number;
    onMoveOrder?: (direction: -1 | 1) => void;
}

interface IOption {
    title: string;
    icon: IIconName;
    onPress?: () => void;
    show?: boolean;
}

function PluginItemInner(props: IPluginItemProps) {
    const {
        plugin: rawPlugin,
        orderIndex = -1,
        orderTotal = 0,
        onMoveOrder,
    } = props;
    const plugin = 'raw' in rawPlugin ? rawPlugin : toLegacyPlugin(rawPlugin);
    const palette = useConceptPalette();
    const enabled = usePluginEnabled(plugin);
    const { t } = useI18N();
    const rerender = useRerender();

    const alternativePluginName =
        pluginManager.getAlternativePluginName(plugin);

    const options: IOption[] = [
        {
            title: t('pluginSetting.pluginItem.options.updatePlugin'),
            icon: 'arrow-path',
            async onPress() {
                try {
                    await pluginManager.updatePlugin(plugin);
                    Toast.success(t('toast.pluginUpdateSuccess'));
                } catch (e: unknown) {
                    Toast.warn(
                        (e as Error | undefined)?.message ??
                            t('toast.failToUpdatePlugin'),
                    );
                }
            },
            show: !!plugin.instance.srcUrl,
        },
        {
            title: t('pluginSetting.pluginItem.options.sharePlugin'),
            icon: 'share',
            async onPress() {
                try {
                    Clipboard.setString(plugin.instance.srcUrl!);
                    Toast.success(t('toast.copiedToClipboard'));
                } catch (e: unknown) {
                    Toast.warn(
                        (e as Error | undefined)?.message ??
                            t('toast.failToSharePlugin'),
                    );
                }
            },
            show: !!plugin.instance.srcUrl,
        },
        {
            title: t('pluginSetting.pluginItem.options.uninstallPlugin'),
            icon: 'trash-outline',
            show: true,
            onPress() {
                showDialog('SimpleDialog', {
                    title: t(
                        'pluginSetting.pluginItem.options.uninstallPlugin',
                    ),
                    content: t(
                        'pluginSetting.pluginItem.options.uninstallPluginContent',
                        {
                            name: plugin.name,
                        },
                    ),
                    async onOk() {
                        try {
                            await pluginManager.uninstallPlugin(plugin.hash);
                            Toast.success(t('toast.pluginUninstalled'));
                        } catch {
                            Toast.warn(t('toast.failToUpdatePlugin'));
                        }
                    },
                });
            },
        },
        {
            title: t('pluginSetting.pluginItem.options.networkAndLogin'),
            icon: 'shield-keyhole-outline',
            show: true,
            onPress() {
                // 只陈述事实：插件自己连哪些平台、需要哪种登录。不做能力拦截。
                const pkg = EXTENSION_PACKAGES.find(
                    p => p.platform === plugin.instance.platform,
                );
                const vendorLines = (pkg?.vendors ?? [])
                    .slice()
                    .sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9))
                    .map(v => {
                        const login =
                            v.abilities.login === 'qr'
                                ? t('pluginSetting.pluginItem.login.qr')
                                : v.abilities.login === 'cookie'
                                ? t('pluginSetting.pluginItem.login.cookie')
                                : t('pluginSetting.pluginItem.login.none');
                        return `${v.name} · ${t(
                            'pluginSetting.pluginItem.loginLabel',
                            { way: login },
                        )}`;
                    });
                const vars = (plugin.instance.userVariables ?? []) as Array<{
                    key: string;
                    name?: string;
                    hint?: string;
                }>;
                const varLines = vars.map(
                    v => `${v.name ?? v.key}${v.hint ? `（${v.hint}）` : ''}`,
                );
                showDialog('SimpleDialog', {
                    title: t(
                        'pluginSetting.pluginItem.options.networkAndLogin',
                    ),
                    content: [
                        vendorLines.length
                            ? vendorLines.join('\n')
                            : t('pluginSetting.pluginItem.noVendorDecl'),
                        '',
                        varLines.length
                            ? `${t(
                                  'pluginSetting.pluginItem.loginItems',
                              )}\n${varLines.join('\n')}`
                            : t('pluginSetting.pluginItem.noLoginItems'),
                        '',
                        t('pluginSetting.pluginItem.networkNote'),
                    ].join('\n'),
                });
            },
        },
        {
            title: t('pluginSetting.pluginItem.options.alternativePlugin'),
            icon: 'strategy',
            show: true,
            onPress() {
                showDialog('RadioDialog', {
                    content: pluginManager
                        .getSortedPluginsWithAbility('getMediaSource')
                        .map(it => it.name),
                    title: t(
                        'pluginSetting.pluginItem.dialog.setAlternativePluginTitle',
                    ),
                    defaultSelected: pluginManager.getAlternativePluginName(
                        plugin,
                    ) as any,
                    onOk(value: string | number) {
                        if (value === plugin.name) {
                            pluginManager.setAlternativePluginName(
                                plugin,
                                null as any,
                            );
                        } else {
                            pluginManager.setAlternativePluginName(
                                plugin,
                                value as any,
                            );
                        }
                        rerender();
                    },
                    tip: t(
                        'pluginSetting.pluginItem.dialog.setAlternativePluginTip',
                    ),
                });
            },
        },
        {
            title: t('pluginSetting.pluginItem.options.importMusic'),
            icon: 'arrow-right-end-on-rectangle',
            onPress() {
                showPanel('SimpleInput', {
                    title: t('pluginSetting.pluginItem.options.importMusic'),
                    placeholder: t(
                        'pluginSetting.pluginItem.options.importMusicPlaceHolder',
                    ),
                    hints: plugin.instance.hints?.importMusicItem
                        ? [plugin.instance.hints.importMusicItem]
                        : undefined,
                    maxLength: 1000,
                    async onOk(text: string) {
                        const result = await plugin.methods.importMusicItem(
                            text,
                        );
                        if (result) {
                            showDialog('SimpleDialog', {
                                title: t(
                                    'pluginSetting.pluginItem.options.importDialogTitle',
                                ),
                                content: t(
                                    'pluginSetting.pluginItem.options.importMusicDialogContent',
                                    {
                                        name: result.title,
                                    },
                                ),
                                onOk() {
                                    showPanel('AddToMusicSheet', {
                                        musicItem: result,
                                        newSheetDefaultName: t(
                                            'pluginSetting.pluginItem.options.importMusicToSheetName',
                                            {
                                                name: plugin.name,
                                            },
                                        ),
                                    });
                                },
                            });
                        } else {
                            Toast.warn(t('toast.failToImportMusic'));
                        }
                    },
                });
            },
            show: !!plugin.supportedMethods.has('importMusicItem'),
        },
        {
            title: t('pluginSetting.pluginItem.options.importSheet'),
            icon: 'arrow-right-end-on-rectangle',
            onPress() {
                showPanel('SimpleInput', {
                    title: t('pluginSetting.pluginItem.options.importSheet'),
                    placeholder: t(
                        'pluginSetting.pluginItem.options.importSheetPlaceHolder',
                    ),
                    hints: plugin.instance.hints?.importMusicSheet
                        ? [plugin.instance.hints.importMusicSheet]
                        : undefined,
                    maxLength: 1000,
                    async onOk(text: string, closePanel: () => void) {
                        Toast.success(t('toast.importing'));
                        closePanel();
                        const result = await pluginManager.callPluginMethod<
                            IMusic.IMusicItem[] | null
                        >(
                            plugin,
                            ['importMusicSheet', 'importPlaylist'],
                            [text],
                            null,
                        );
                        if (result && result.length > 0) {
                            showDialog('SimpleDialog', {
                                title: t(
                                    'pluginSetting.pluginItem.options.importDialogTitle',
                                ),
                                content: t(
                                    'pluginSetting.pluginItem.options.importSheetDialogContent',
                                    {
                                        count: result.length,
                                    },
                                ),
                                onOk() {
                                    showPanel('AddToMusicSheet', {
                                        musicItem: result,
                                    });
                                },
                            });
                        } else {
                            Toast.warn(t('toast.failToImportSheet'));
                        }
                    },
                });
            },
            show: !!plugin.supportedMethods.has('importMusicSheet'),
        },
        {
            title: t('pluginSetting.pluginItem.options.userVariables'),
            icon: 'code-bracket-square',
            onPress() {
                if (Array.isArray(plugin.instance.userVariables)) {
                    showPanel('SetUserVariables', {
                        async onOk(
                            newValue: Record<string, string>,
                            closePanel: () => void,
                        ) {
                            pluginManager.setUserVariables(plugin, newValue);
                            Toast.success(t('toast.settingSuccess'));
                            closePanel();
                        },
                        variables: plugin.instance.userVariables,
                        initValues: pluginManager.getUserVariables(plugin),
                    });
                }
            },
            show: Array.isArray(plugin.instance.userVariables),
        },
    ];

    return (
        <View
            style={[
                styles.container,
                {
                    backgroundColor: palette.surface,
                },
            ]}
        >
            <View style={styles.header}>
                <View style={styles.headerPluginContainer}>
                    {orderIndex >= 0 ? (
                        <View style={styles.orderBadge}>
                            <ThemeText style={styles.orderBadgeText}>
                                {`${orderIndex + 1}`}
                            </ThemeText>
                        </View>
                    ) : null}
                    <ThemeText numberOfLines={1} fontSize="title">
                        {plugin.name}
                    </ThemeText>
                    {plugin.instance.description?.length ? (
                        <IconButton
                            name="question-mark-circle"
                            sizeType="light"
                            onPress={() => {
                                showDialog('MarkdownDialog', {
                                    title: plugin.name,
                                    markdownContent:
                                        plugin.instance.description!,
                                });
                            }}
                        />
                    ) : null}
                </View>
                {orderIndex >= 0 && orderTotal > 1 ? (
                    <View style={styles.orderActions}>
                        <Pressable
                            hitSlop={8}
                            disabled={orderIndex === 0}
                            accessibilityRole="button"
                            onPress={() => onMoveOrder?.(-1)}
                            style={[
                                styles.orderButton,
                                orderIndex === 0 && styles.orderButtonDisabled,
                            ]}
                        >
                            <ThemeText style={styles.orderButtonText}>
                                {'↑'}
                            </ThemeText>
                        </Pressable>
                        <Pressable
                            hitSlop={8}
                            disabled={orderIndex === orderTotal - 1}
                            accessibilityRole="button"
                            onPress={() => onMoveOrder?.(1)}
                            style={[
                                styles.orderButton,
                                orderIndex === orderTotal - 1 &&
                                    styles.orderButtonDisabled,
                            ]}
                        >
                            <ThemeText style={styles.orderButtonText}>
                                {'↓'}
                            </ThemeText>
                        </Pressable>
                    </View>
                ) : null}
                <ThemeSwitch
                    value={enabled}
                    onValueChange={val => {
                        pluginManager.setPluginEnabled(plugin, val);
                    }}
                />
            </View>
            <View style={styles.description}>
                <ThemeText fontSize="subTitle" fontColor="textSecondary">
                    {t('pluginSetting.pluginItem.versionHint', {
                        version: plugin.instance.version,
                    })}
                </ThemeText>
                {plugin.instance.author ? (
                    <ThemeText
                        fontSize="subTitle"
                        fontColor="textSecondary"
                        numberOfLines={1}
                        style={styles.author}
                    >
                        {t('pluginSetting.pluginItem.author', {
                            author: plugin.instance.author,
                        })}
                    </ThemeText>
                ) : null}
            </View>
            {alternativePluginName ? (
                <View style={styles.alternativePluginDescription}>
                    <ThemeText fontSize="subTitle" fontColor="textSecondary">
                        {t('pluginSetting.pluginItem.alternativePlugin', {
                            name: alternativePluginName,
                        })}
                    </ThemeText>
                </View>
            ) : null}
            <View style={styles.contents}>
                {options.map((it, index) =>
                    it.show !== false ? (
                        <IconTextButton
                            key={index}
                            icon={it.icon}
                            onPress={it.onPress}
                        >
                            {it.title}
                        </IconTextButton>
                    ) : null,
                )}
            </View>
        </View>
        // <List.Accordion
        //     theme={{
        //         colors: {
        //             primary: colors.textHighlight,
        //         },
        //     }}
        //     style={{
        //         height: ITEM_HEIGHT_BIG,
        //     }}
        //     titleStyle={[
        //         {
        //             fontSize: fontSizeConst.title,
        //             fontWeight: fontWeightConst.semibold,
        //         },
        //         plugin.state === 'error' ? {color: 'red'} : undefined,
        //     ]}
        //     key={`plg-${plugin.hash}`}
        //     title={`${plugin.name}${
        //         plugin.instance.version ? `(${plugin.instance.version})` : ''
        //     }`}
        //     description={
        //         plugin.stateCode === PluginStateCode.VersionNotMatch
        //             ? '插件和app版本不兼容'
        //             : plugin.stateCode === PluginStateCode.CannotParse
        //             ? '无法解析插件'
        //             : undefined
        //     }>
        //     {options.map(_ =>
        //         _.show ? (
        //             <ListItem
        //                 withHorizontalPadding
        //                 key={`${plugin.hash}${_.title}`}
        //                 onPress={_.onPress}>
        //                 <ListItem.ListItemIcon icon={_.icon} />
        //                 <ListItem.Content title={_.title} />
        //             </ListItem>
        //         ) : null,
        //     )}
        // </List.Accordion>
    );
}

const PluginItem = memo(PluginItemInner, (prev, curr) => {
    // 顺序变了但插件对象没变，也必须重渲染：序号和上下移按钮的可用态都依赖 index
    return (
        prev.plugin === curr.plugin &&
        prev.orderIndex === curr.orderIndex &&
        prev.orderTotal === curr.orderTotal
    );
});
export default PluginItem;

const styles = responsiveStyles(() =>
    StyleSheet.create({
        orderBadge: {
            minWidth: rpx(40),
            height: rpx(40),
            paddingHorizontal: rpx(8),
            borderRadius: rpx(20),
            alignItems: 'center',
            justifyContent: 'center',
            marginRight: rpx(12),
        },
        orderBadgeText: {
            fontSize: rpx(22),
            fontWeight: '700',
        },
        orderActions: {
            flexDirection: 'row',
            alignItems: 'center',
            marginRight: rpx(8),
        },
        orderButton: {
            width: rpx(52),
            height: rpx(52),
            alignItems: 'center',
            justifyContent: 'center',
        },
        orderButtonDisabled: {
            opacity: 0.25,
        },
        orderButtonText: {
            fontSize: rpx(30),
        },
        container: {
            flex: 1,
            borderRadius: rpx(8),
            marginHorizontal: rpx(24),
            paddingVertical: rpx(18),
            marginTop: rpx(36),
        },
        header: {
            paddingHorizontal: rpx(16),
            flexDirection: 'row',
            alignItems: 'center',
        },
        headerPluginContainer: {
            flexShrink: 1,
            flexGrow: 1,
            flexDirection: 'row',
            gap: rpx(8),
            alignItems: 'center',
        },
        author: {
            marginLeft: rpx(24),
            flexShrink: 1,
            flexGrow: 1,
        },
        description: {
            marginHorizontal: rpx(16),
            marginVertical: rpx(24),
            flexDirection: 'row',
        },
        alternativePluginDescription: {
            marginHorizontal: rpx(16),
            marginBottom: rpx(24),
            flexDirection: 'row',
        },
        contents: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: rpx(16),
        },
    }),
);
