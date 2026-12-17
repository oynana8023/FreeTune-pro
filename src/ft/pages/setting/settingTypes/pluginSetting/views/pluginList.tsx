import AppBar from '@ft/base/appBar';
import Empty from '@ft/base/empty';
import Fab from '@ft/base/fab';
import HorizontalSafeAreaView from '@ft/base/horizontalSafeAreaView';
import { IIconName } from '@ft/base/icon';
import Loading from '@ft/base/loading';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { showPanel } from '@ft/components/panels/usePanel';
import { installPluginsFromZip } from '@ft/core/zipImport';
import { useI18N } from '@ft/i18n';
import { IInstallPluginResult } from '@ft/types/core/pluginManager';
import { trace } from '@ft/utils/log';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import { useNavigation } from '@react-navigation/native';
import axios from 'axios';
import * as DocumentPicker from 'expo-document-picker';
import React, { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';

import Config from '@/compat/appConfig';
import PluginManager, { useSortedPlugins } from '@/compat/pluginManager';
import {
    formatDomainList,
    scanDomains,
    type IDomainHit,
} from '@/ft/extensions/domainScan';
import { fetchTextWithMirrors } from '@/ft/extensions/githubMirror';
import {
    resolveRepoManifest,
    resolveRepoManifestUrl,
} from '@/ft/extensions/registry';
import { showConfirm } from '@/ft/utils/confirm';
import { readAsStringAsync } from '@/ft/utils/fileSystemShim';

import PluginItem from '../components/pluginItem';

interface IOption {
    icon: IIconName;
    title: string;
    onPress?: () => void;
}

/**
 * 取源顺序说明（可解释性）
 *
 * 用户最常问的一句是「为什么这首歌放的是别家的」。答案其实有固定规则，
 * 只是以前只写在代码里：按插件排序从上往下、同厂商换源有 90 秒冷却、
 * 跨源只认同名同歌手、歌词永远跟着真正出声的那个源。这里把它摊在插件列表顶部。
 */
function SourceOrderCard({
    plugins,
}: {
    plugins: ReturnType<typeof useSortedPlugins>;
}) {
    const { t } = useI18N();
    const enabled = plugins.filter(plugin => plugin.enabled);
    const lines = [
        t('plugin.order.line.order'),
        t('plugin.order.line.cooldown'),
        t('plugin.order.line.strict'),
        t('plugin.order.line.lyric'),
    ];
    return (
        <View style={style.orderCard}>
            <ThemeText style={style.orderTitle}>
                {t('plugin.order.title')}
            </ThemeText>
            {enabled.length ? (
                <ThemeText style={style.orderList}>
                    {enabled
                        .map((plugin, index) => `${index + 1}. ${plugin.name}`)
                        .join('  ')}
                </ThemeText>
            ) : null}
            {lines.map((line, index) => (
                <ThemeText key={index} style={style.orderLine}>
                    {line}
                </ThemeText>
            ))}
        </View>
    );
}

/**
 * 装前把插件会连的域名摆给用户看（R8.1 第一层）。
 * 只读源码文本做正则，不联网、不改插件；用户不确认就不装。
 * 读不到源码时放行——不能因为扫描失败把正常安装也堵死。
 */
async function confirmDomains(
    code: string,
    name: string,
    t: ReturnType<typeof useI18N>['t'],
): Promise<boolean> {
    const hits = scanDomains(code);
    if (!hits.length) return true;
    return showConfirm({
        title: t('plugin.scan.title'),
        message: t('plugin.scan.body', {
            name,
            list: formatDomainList(hits),
        }),
        cancelText: t('common.cancel'),
    });
}

/**
 * 网络地址导入的装前体检（R8.1 第二层）。
 *
 * 不做「先探一次再让管理器下载一次」的双请求：抓下来的这份字节先扫描，
 * 扫过之后直接用它安装（srcUrl 仍记原地址，「更新全部」才找得回来）。
 */
async function fetchForScan(
    url: string,
    t: ReturnType<typeof useI18N>['t'],
): Promise<string | null> {
    try {
        const text = (await axios.get(url, { responseType: 'text' })).data;
        if (typeof text !== 'string' || !text.length) return null;
        const ok = await confirmDomains(text, url.split('/').pop() ?? url, t);
        if (!ok) throw new Error(t('plugin.scan.cancelled'));
        return text;
    } catch (e: unknown) {
        if ((e as Error | undefined)?.message === t('plugin.scan.cancelled'))
            throw e;
        // 扫描拿不到源码不该挡住安装：退回原路径，让管理器自己下载并报错
        return null;
    }
}

/**
 * 批量安装（订阅清单一次展开多个插件）
 *
 * 以前是 Promise.all(urls.map(单个安装))：每个文件各自弹一次「安装前检查」，
 * 五个对话框同时压上来，后弹的会把先弹的顶掉当取消 → 结果全失败，用户只能一个个点。
 * 现在：先把源码全抓下来、域名合并成一份清单、只确认一次，再串行安装。
 */
async function installBatchFromUrls(
    urls: string[],
    t: ReturnType<typeof useI18N>['t'],
): Promise<IInstallPluginResult[]> {
    const fetched = await Promise.all(
        urls.map(async url => {
            try {
                const text = (await axios.get(url, { responseType: 'text' }))
                    .data;
                return {
                    url,
                    text: typeof text === 'string' && text.length ? text : null,
                };
            } catch {
                return { url, text: null };
            }
        }),
    );
    // 按 host 合并（保留不安全标记），整批只确认一次
    const domains = new Map<string, IDomainHit>();
    fetched.forEach(item => {
        if (!item.text) {
            return;
        }
        scanDomains(item.text).forEach(hit => {
            const seen = domains.get(hit.host);
            if (!seen) {
                domains.set(hit.host, hit);
                return;
            }
            domains.set(hit.host, {
                host: hit.host,
                secure: seen.secure && hit.secure,
                count: seen.count + hit.count,
            });
        });
    });
    if (domains.size) {
        const ok = await showConfirm({
            title: t('plugin.scan.title'),
            message: t('plugin.scan.body', {
                name: `${String(urls.length)} 个插件`,
                list: formatDomainList(Array.from(domains.values())),
            }),
            cancelText: t('common.cancel'),
        });
        if (!ok) {
            throw new Error(t('plugin.scan.cancelled'));
        }
    }
    const results: IInstallPluginResult[] = [];
    for (const item of fetched) {
        if (item.text) {
            results.push(
                await PluginManager.installPluginFromSource(
                    item.text,
                    item.url,
                ),
            );
            continue;
        }
        results.push(
            await PluginManager.installPluginFromUrl(item.url, {
                notCheckVersion: Config.getConfig(
                    'basic.notCheckPluginVersion',
                ),
            }),
        );
    }
    return results;
}

export default function PluginList() {
    const plugins = useSortedPlugins();
    const { t } = useI18N();

    const [loading, setLoading] = useState(false);

    const navigator = useNavigation<any>();

    const menuOptions: IOption[] = [
        {
            icon: 'bookmark-square',
            title: t('pluginSetting.menu.subscriptionSetting'),
            async onPress() {
                navigator.navigate('/pluginsetting/subscribe');
            },
        },
        {
            icon: 'bars-3',
            title: t('pluginSetting.menu.sort'),
            onPress() {
                navigator.navigate('/pluginsetting/sort');
            },
        },
        {
            icon: 'trash-outline',
            title: t('pluginSetting.menu.uninstallAll'),
            onPress() {
                showDialog('SimpleDialog', {
                    title: t('pluginSetting.menu.uninstallAll'),
                    content: t('pluginSetting.menu.uninstallAllContent'),
                    async onOk() {
                        setLoading(true);
                        await PluginManager.uninstallAllPlugins();
                        setLoading(false);
                    },
                });
            },
        },
    ];

    async function onInstallFromLocalClick() {
        try {
            const results = await DocumentPicker.getDocumentAsync({
                copyToCacheDirectory: true,
                multiple: true,
                type: [
                    'application/javascript',
                    'text/javascript',
                    'application/zip',
                    'application/x-zip-compressed',
                ],
            });
            if (results.canceled) {
                // 用户取消
                return;
            }
            setLoading(true);

            const installResults = (
                await Promise.all(
                    results.assets.map(async it => {
                        // zip 包：解出所有 .js 逐个装，结果铺平
                        if (/\.zip$/i.test(it.name ?? it.uri)) {
                            try {
                                return await installPluginsFromZip(it.uri);
                            } catch (e: unknown) {
                                return [
                                    {
                                        success: false,
                                        message: String(
                                            (e as Error | undefined)?.message ??
                                                e,
                                        ),
                                    } as IInstallPluginResult,
                                ];
                            }
                        }
                        try {
                            if (/\.js$/i.test(it.name ?? it.uri)) {
                                let code = '';
                                try {
                                    code = await readAsStringAsync(it.uri, {
                                        encoding: 'utf8',
                                    });
                                } catch {
                                    code = '';
                                }
                                const ok = await confirmDomains(
                                    code,
                                    it.name ?? t('plugin.itemFallback'),
                                    t,
                                );
                                if (!ok) {
                                    return [
                                        {
                                            success: false,
                                            message: t('plugin.scan.cancelled'),
                                        } as IInstallPluginResult,
                                    ];
                                }
                            }
                            const one =
                                await PluginManager.installPluginFromLocalFile(
                                    it.uri,
                                    {
                                        notCheckVersion: Config.getConfig(
                                            'basic.notCheckPluginVersion',
                                        ),
                                        useExpoFs: true,
                                    },
                                );
                            return [one];
                        } catch (e: unknown) {
                            return [
                                {
                                    success: false,
                                    message:
                                        (e as Error | undefined)?.message ??
                                        t('plugin.unknownError'),
                                } as IInstallPluginResult,
                            ];
                        }
                    }),
                )
            ).flat();
            // 检查真实安装结果，不能无条件提示"成功"——否则插件实际失败用户却被误导
            const failed = installResults.filter(r => !r.success);
            if (failed.length) {
                const reasons = failed
                    .map(r =>
                        t('plugin.listLine', {
                            name: r.pluginName ?? t('plugin.itemFallback'),
                            message: r.message ?? t('plugin.failFallback'),
                        }),
                    )
                    .join('\n');
                Toast.warn(t('plugin.installFailed', { reasons }), {
                    type: 'warn',
                });
            } else {
                // 跳过 / 已是同源最新时，结果里带原因，别让用户以为换了新版本
                const note = installResults[0]?.message;
                Toast.success(
                    t('toast.installPluginSuccess') +
                        (note ? ` · ${note}` : ''),
                );
            }
        } catch (e: unknown) {
            trace('插件安装失败', (e as Error | undefined)?.message);
            Toast.warn(
                t('toast.installPluginFail', {
                    reason: (e as Error | undefined)?.message ?? '',
                }),
            );
        }
        setLoading(false);
    }

    async function onInstallFromNetworkClick() {
        showPanel('SimpleInput', {
            title: t('pluginSetting.menu.installPlugin'),
            placeholder: t('pluginSetting.menu.installPluginDialogPlaceholder'),
            maxLength: 200,
            async onOk(text: string, closePanel: () => void) {
                setLoading(true);
                closePanel();

                const raw = text.trim();
                const looksRepo =
                    /github\.com|raw\.githubusercontent\.com|gitee\.com/i.test(
                        raw,
                    ) && !/\.js(\?|$)/i.test(raw);
                let result: IInstallPluginResult[] = [];
                if (looksRepo) {
                    // 在线仓库导入：先读仓库里的 manifest.json，再按清单逐个装
                    const pkgs = await resolveRepoManifest(raw);
                    if (pkgs.length) {
                        for (const pkg of pkgs) {
                            const one = await installPluginFromUrl(
                                pkg.urls?.[0] ?? '',
                                t,
                            ).catch(() => []);
                            result.push(...one);
                        }
                    } else {
                        Toast.warn('仓库里没有找到 plugins/manifest.json');
                        setLoading(false);
                        return;
                    }
                } else {
                    result = await installPluginFromUrl(raw, t);
                }

                // 检查是否全部安装成功
                const successResults: IInstallPluginResult[] = [];
                const failResults: IInstallPluginResult[] = [];
                for (const item of result) {
                    if (!item) continue;
                    if (item.success) {
                        successResults.push(item);
                    } else {
                        failResults.push(item);
                    }
                }

                if (!failResults.length) {
                    const extra = successResults[0]?.message;
                    Toast.success(
                        t('toast.installPluginSuccess') +
                            (extra ? ` · ${extra}` : ''),
                    );
                } else {
                    Toast.warn(
                        successResults.length
                            ? t('toast.partialPluginInstallFailed')
                            : t('toast.allPluginInstallFailed'),
                        {
                            type: 'warn',
                            actionText: t('common.view'),
                            onActionClick: () => {
                                showDialog('SimpleDialog', {
                                    title: t(
                                        'pluginSetting.menu.pluginInstallFailedDialogTitle',
                                    ),
                                    content: t(
                                        'pluginSetting.pluginInstallFailedDialogContent',
                                        {
                                            detail: failResults
                                                .map(
                                                    it =>
                                                        (it.pluginUrl ?? '') +
                                                        '\n' +
                                                        t(
                                                            'pluginSetting.failReason',
                                                            {
                                                                reason:
                                                                    it.message ??
                                                                    '',
                                                            },
                                                        ),
                                                )
                                                .join('\n-----\n'),
                                        },
                                    ),
                                });
                            },
                        },
                    );
                }

                setLoading(false);
            },
        });
    }

    async function onSubscribeClick() {
        const urls = Config.getConfig<string>('plugin.subscribeUrl');
        if (!urls) {
            Toast.warn(t('toast.noSubscription'));
        }
        setLoading(true);

        const successResults: IInstallPluginResult[] = [];
        const failResults: IInstallPluginResult[] = [];

        try {
            const urlItems = JSON.parse(urls!) as unknown;
            if (Array.isArray(urlItems)) {
                for (const item of urlItems as Array<{ url: string }>) {
                    const result = await installPluginFromUrl(item.url, t);
                    if (result[0]) {
                        if (result[0].success) {
                            successResults.push(result[0]);
                        } else {
                            failResults.push(result[0]);
                        }
                    } else {
                        // 清单解析成 0 个插件：以前这里静默跳过，用户只看到「订阅完了没反应」
                        failResults.push({
                            success: false,
                            message: t('toast.subscriptionInvalid'),
                            pluginUrl: item.url,
                        });
                    }
                }
            } else {
                throw new Error();
            }

            if (!failResults.length) {
                const extra = successResults[0]?.message;
                Toast.success(
                    t('toast.installPluginSuccess') +
                        (extra ? ` · ${extra}` : ''),
                );
            } else {
                Toast.warn(
                    successResults.length
                        ? t('toast.partialPluginInstallFailed')
                        : t('toast.allPluginInstallFailed'),
                    {
                        type: 'warn',
                        actionText: t('common.view'),
                        onActionClick: () => {
                            showDialog('SimpleDialog', {
                                title: t(
                                    'pluginSetting.menu.pluginInstallFailedDialogTitle',
                                ),
                                content: t(
                                    'pluginSetting.pluginInstallFailedDialogContent',
                                    {
                                        detail: failResults
                                            .map(
                                                it =>
                                                    (it.pluginUrl ?? '') +
                                                    '\n' +
                                                    t(
                                                        'pluginSetting.failReason',
                                                        {
                                                            reason:
                                                                it.message ??
                                                                '',
                                                        },
                                                    ),
                                            )
                                            .join('\n-----\n'),
                                    },
                                ),
                            });
                        },
                    },
                );
            }
        } catch {
            if (urls?.length) {
                const result = await installPluginFromUrl(urls, t);
                const first = result[0];
                if (first) {
                    if (first.success) {
                        Toast.success(t('toast.installPluginSuccess'));
                    } else {
                        Toast.warn(
                            t('toast.partialPluginInstallFailedWithReason', {
                                reason: first.message ?? '',
                            }),
                        );
                    }
                } else {
                    Toast.warn(t('toast.subscriptionInvalid'));
                }
            }
        }
        setLoading(false);
    }

    async function onUpdateAllClick() {
        const enabledPlugins = PluginManager.getEnabledPlugins();
        setLoading(true);

        const successResults: IInstallPluginResult[] = [];
        const failResults: IInstallPluginResult[] = [];

        try {
            for (const plugin of enabledPlugins) {
                const srcUrl = plugin.instance.srcUrl;
                if (srcUrl) {
                    const result = await installPluginFromUrl(srcUrl, t);
                    if (result[0]) {
                        if (result[0].success) {
                            successResults.push(result[0]);
                        } else {
                            failResults.push(result[0]);
                        }
                    }
                }
            }

            if (!failResults.length) {
                Toast.success(t('toast.updatePluginSuccess'));
            } else {
                Toast.warn(
                    successResults.length
                        ? t('toast.partialPluginUpdateFailed')
                        : t('toast.allPluginUpdateFailed'),
                    {
                        type: 'warn',
                        actionText: t('common.view'),
                        onActionClick: () => {
                            showDialog('SimpleDialog', {
                                title: t(
                                    'pluginSetting.menu.pluginUpdateFailedDialogTitle',
                                ),
                                content: t(
                                    'pluginSetting.pluginUpdateFailedDialogContent',
                                    {
                                        detail: failResults
                                            .map(
                                                it =>
                                                    (it.pluginUrl ?? '') +
                                                    '\n' +
                                                    t(
                                                        'pluginSetting.failReason',
                                                        {
                                                            reason:
                                                                it.message ??
                                                                '',
                                                        },
                                                    ),
                                            )
                                            .join('\n-----\n'),
                                    },
                                ),
                            });
                        },
                    },
                );
            }
        } catch (e: unknown) {
            Toast.warn(
                t('toast.unknownError', {
                    reason: (e as Error | undefined)?.message ?? e,
                }),
            );
        }
        setLoading(false);
    }

    return (
        <>
            <AppBar menu={menuOptions}>{t('sidebar.pluginManagement')}</AppBar>
            <HorizontalSafeAreaView style={style.wrapper}>
                <>
                    {loading ? (
                        <Loading />
                    ) : (
                        <FlatList
                            ListEmptyComponent={Empty}
                            ListHeaderComponent={
                                <>
                                    <ThemeText style={style.disclaimer}>
                                        {t('plugin.disclaimer')}
                                    </ThemeText>
                                    <SourceOrderCard plugins={plugins ?? []} />
                                </>
                            }
                            ListFooterComponent={<View style={style.blank} />}
                            data={plugins ?? []}
                            keyExtractor={_ => _.hash}
                            renderItem={({ item: plugin, index }) => (
                                <PluginItem
                                    key={plugin.hash}
                                    plugin={plugin}
                                    orderIndex={index}
                                    orderTotal={(plugins ?? []).length}
                                    onMoveOrder={direction => {
                                        const list = [...(plugins ?? [])];
                                        const target = index + direction;
                                        if (
                                            target < 0 ||
                                            target >= list.length
                                        ) {
                                            return;
                                        }
                                        [list[index], list[target]] = [
                                            list[target]!,
                                            list[index]!,
                                        ];
                                        PluginManager.setPluginOrder(list);
                                        Toast.success(t('toast.saveSuccess'));
                                    }}
                                />
                            )}
                        />
                    )}

                    <Fab
                        icon="plus"
                        accessibilityLabel={t(
                            'pluginSetting.menu.installPlugin',
                        )}
                        onPress={() => {
                            showPanel('SimpleSelect', {
                                header: t('pluginSetting.menu.installPlugin'),
                                candidates: [
                                    {
                                        value: 'installLocal',
                                        title: t(
                                            'pluginSetting.fabOptions.installFromLocal',
                                        ),
                                    },
                                    {
                                        value: 'installNetwork',
                                        title: t(
                                            'pluginSetting.fabOptions.installFromNetwork',
                                        ),
                                    },
                                    {
                                        value: 'updateAll',
                                        title: t(
                                            'pluginSetting.fabOptions.updateAllPlugins',
                                        ),
                                    },
                                    {
                                        value: 'updateSubscription',
                                        title: t(
                                            'pluginSetting.fabOptions.updateSubscription',
                                        ),
                                    },
                                ],
                                onPress(item: {
                                    value: string | number;
                                    title?: string;
                                }) {
                                    if (item.value === 'installLocal') {
                                        onInstallFromLocalClick();
                                    } else if (
                                        item.value === 'installNetwork'
                                    ) {
                                        onInstallFromNetworkClick();
                                    } else if (
                                        item.value === 'updateSubscription'
                                    ) {
                                        onSubscribeClick();
                                    } else if (item.value === 'updateAll') {
                                        onUpdateAllClick();
                                    }
                                },
                            });
                        }}
                    />
                </>
            </HorizontalSafeAreaView>
        </>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            width: '100%',
            flex: 1,
        },
        disclaimer: {
            paddingHorizontal: rpx(24),
            paddingVertical: rpx(20),
            fontSize: rpx(22),
            lineHeight: rpx(34),
            opacity: 0.6,
        },
        orderCard: {
            marginHorizontal: rpx(24),
            marginBottom: rpx(24),
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(18),
            borderRadius: rpx(12),
            backgroundColor: 'rgba(127,127,127,0.08)',
        },
        orderTitle: {
            fontSize: rpx(24),
            fontWeight: '600',
            marginBottom: rpx(10),
        },
        orderList: {
            fontSize: rpx(22),
            lineHeight: rpx(32),
            marginBottom: rpx(8),
        },
        orderLine: {
            fontSize: rpx(22),
            lineHeight: rpx(32),
            opacity: 0.7,
        },
        blank: {
            height: rpx(200),
        },
    }),
);

async function installPluginFromUrl(
    text: string,
    t?: ReturnType<typeof useI18N>['t'],
): Promise<IInstallPluginResult[]> {
    try {
        let urls: string[] = [];
        let inputUrl = text.trim();
        // 仓库首页地址：先归一成 raw 清单地址，「更新订阅」里存了仓库地址也能用
        if (
            /gitee\.com|github\.com/i.test(inputUrl) &&
            !/\.(js|json)([?#]|$)/i.test(inputUrl)
        ) {
            const resolved = await resolveRepoManifestUrl(inputUrl);
            if (resolved) {
                inputUrl = resolved;
            }
        }
        if (inputUrl.endsWith('.json')) {
            const hit = await fetchTextWithMirrors(inputUrl);
            if (!hit) {
                throw new Error(`读取清单失败：${inputUrl}`);
            }
            const jsonFile = JSON.parse(hit.text);
            /**
             * {
             *     plugins: [{
             *          version: xxx,
             *          url: xxx
             *      }]
             * }
             */
            /**
             * 两种清单都要认：
             * 1) 老的 { plugins: [{ url }] }
             * 2) 我们文档 / 仓库在用的 schema 2 { packages: [{ file }] }（file 相对清单目录）
             * 只认第一种是这次「订阅完什么都没装」的根因：清单被当成空列表，一个都没装
             */
            const base = inputUrl.split(/[?#]/)[0] ?? inputUrl;
            const dir = base.slice(0, base.lastIndexOf('/') + 1);
            const resolve = (raw: unknown): string => {
                const value = typeof raw === 'string' ? raw.trim() : '';
                if (!value) {
                    return '';
                }
                if (/^https?:\/\//i.test(value)) {
                    return value;
                }
                return dir ? dir + value : value;
            };
            const packages = Array.isArray(jsonFile?.packages)
                ? jsonFile.packages
                : undefined;
            if (packages) {
                urls = packages
                    .flatMap((entry: { file?: string; url?: string }) => [
                        resolve(entry?.file),
                        resolve(entry?.url),
                    ])
                    .filter(
                        (url: string, index: number, all: string[]) =>
                            Boolean(url) && all.indexOf(url) === index,
                    );
            } else {
                urls = (jsonFile?.plugins ?? [])
                    .map((_: { url?: string }) => resolve(_?.url))
                    .filter(Boolean);
            }
        } else {
            urls = [inputUrl];
        }
        if (urls.length > 1 && t) {
            // 多插件一次确认、串行装完，不再逐个弹「安装前检查」
            return await installBatchFromUrls(urls, t);
        }
        return await Promise.all(
            urls.map(async url => {
                const source = t ? await fetchForScan(url, t) : null;
                if (source) {
                    // 用拿到的这份字节装，srcUrl 仍是原地址：以后「更新全部」还能找回来
                    return PluginManager.installPluginFromSource(source, url);
                }
                return PluginManager.installPluginFromUrl(url, {
                    notCheckVersion: Config.getConfig(
                        'basic.notCheckPluginVersion',
                    ),
                });
            }),
        );
    } catch (e: unknown) {
        return [
            {
                success: false,
                message: (e as Error | undefined)?.message,
                pluginUrl: text,
            },
        ];
    }
}
