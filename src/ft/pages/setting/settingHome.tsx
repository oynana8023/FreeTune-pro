import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import { IIconName } from '@ft/base/icon';
import ListItem, { ListItemHeader } from '@ft/base/listItem';
import StatusBar from '@ft/base/statusBar';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { pluginSupportsAuth } from '@ft/core/authProvider';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React from 'react';
import { Platform, ScrollView, StyleSheet } from 'react-native';
import deviceInfoModule from 'react-native-device-info';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSortedPlugins } from '@/compat/pluginManager';
import { useExtensionInstalled } from '@/ft/extensions/kugouLite';

/**
 * 设置首页（上一级设置栏）
 *
 * 侧栏点击「设置」先进入本页，列出所有设置分类，点进去才是具体设置页
 * （基本设置 / 插件管理 / 主题设置 / 备份与恢复 / 关于）。
 * 竖屏仍从首页抽屉直接带 type 进入子页，不经过这里，因此原样式零影响。
 */
interface ISettingEntry {
    key: string;
    icon: IIconName;
    title: string;
    onPress: () => void;
    rightText?: string;
}

export default function SettingHome() {
    const navigate = useNavigate();
    const { t, getSupportedLanguages, getLanguage, setLanguage } = useI18N();

    const goSetting = (type: string) => {
        navigate(ROUTE_PATH.SETTING, { type });
    };

    const kugouInstalled = useExtensionInstalled();
    const sortedPlugins = useSortedPlugins();
    // 每个「声明了扫码登录」的已启用插件各给一个账号入口：QQ 登 QQ、网易登网易，互不覆盖
    const accountPlugins = sortedPlugins.filter(
        item =>
            item.enabled &&
            pluginSupportsAuth(item.platform) &&
            item.platform !== 'kugou-lite' &&
            item.platform !== 'kg-lite',
    );

    /*
     * 分组按「用户此刻想改什么」排，不按代码模块排。
     * 旧版是「基本 / 其它 / 软件」三组：插件、主题、账号混在一坨，
     * 想换个音源要先猜它在「基本」还是「其它」。现在固定五组，
     * 顺序即使用频率：播放 → 音源 → 外观 → 诊断 → 关于。
     */
    const playEntries: ISettingEntry[] = [
        {
            key: 'basic',
            icon: 'cog-8-tooth',
            title: t('sidebar.basicSettings'),
            onPress: () => goSetting('basic'),
        },
    ];

    const sourceEntries: ISettingEntry[] = [
        {
            key: 'plugin',
            icon: 'javascript',
            title: t('sidebar.pluginManagement'),
            onPress: () => goSetting('plugin'),
        },
    ];

    if (kugouInstalled) {
        sourceEntries.push({
            key: 'kugou-account',
            icon: 'musical-note',
            title: t('setting.kugouAccount'),
            onPress: () => navigate(ROUTE_PATH.KUGOU_ACCOUNT),
        });
    }
    for (const item of accountPlugins) {
        const label = `账号 · ${item.name}`;
        sourceEntries.push({
            key: `account-${item.platform}`,
            icon: 'user',
            title: label,
            onPress: () =>
                navigate(ROUTE_PATH.PLUGIN_ACCOUNT, {
                    platform: item.platform,
                }),
        });
    }

    const appearanceEntries: ISettingEntry[] = [
        {
            key: 'theme',
            icon: 't-shirt-outline',
            title: t('sidebar.themeSettings'),
            onPress: () => goSetting('theme'),
        },
        {
            key: 'language',
            icon: 'language',
            title: t('sidebar.languageSettings'),
            rightText: getLanguage().name,
            onPress: () => {
                showDialog('RadioDialog', {
                    title: t('sidebar.languageSettings'),
                    content: getSupportedLanguages().map(item => ({
                        label: item.name,
                        value: item.locale,
                    })),
                    defaultSelected: getLanguage().locale,
                    onOk(value: string | number) {
                        setLanguage(value as string);
                    },
                });
            },
        },
    ];

    const diagEntries: ISettingEntry[] = [
        {
            key: 'diagnostics',
            icon: 'crosshair',
            title: t('errorLog.title'),
            onPress: () => navigate(ROUTE_PATH.ERROR_LOG),
        },
    ];

    if (Platform.OS === 'android') {
        diagEntries.push({
            key: 'permissions',
            icon: 'shield-keyhole-outline',
            title: t('sidebar.permissionManagement'),
            onPress: () => navigate(ROUTE_PATH.PERMISSIONS),
        });
    }

    const aboutEntries: ISettingEntry[] = [
        {
            key: 'backup',
            icon: 'circle-stack',
            title: t('sidebar.backupAndResume'),
            onPress: () => goSetting('backup'),
        },
        {
            key: 'privacy',
            icon: 'shield-keyhole-outline',
            title: t('privacy.title'),
            onPress: () => navigate(ROUTE_PATH.PRIVACY),
        },
        {
            key: 'about',
            icon: 'information-circle',
            title: `${t(
                'common.about',
            )} ${deviceInfoModule.getApplicationName()}`,
            onPress: () => goSetting('about'),
        },
    ];

    const groups: { key: string; title: string; entries: ISettingEntry[] }[] = [
        { key: 'play', title: t('settingGroup.play'), entries: playEntries },
        {
            key: 'source',
            title: t('settingGroup.source'),
            entries: sourceEntries,
        },
        {
            key: 'appearance',
            title: t('settingGroup.appearance'),
            entries: appearanceEntries,
        },
        {
            key: 'diag',
            title: t('settingGroup.diagnostics'),
            entries: diagEntries,
        },
        { key: 'about', title: t('settingGroup.about'), entries: aboutEntries },
    ];

    const renderEntry = (item: ISettingEntry) => (
        <ListItem withHorizontalPadding key={item.key} onPress={item.onPress}>
            <ListItem.ListItemIcon icon={item.icon} width={rpx(48)} />
            <ListItem.Content title={item.title} />
            {item.rightText ? (
                <ListItem.ListItemText position="right" fontSize="subTitle">
                    {item.rightText}
                </ListItem.ListItemText>
            ) : null}
        </ListItem>
    );

    return (
        <SafeAreaView edges={['bottom', 'top']} style={styles.wrapper}>
            <ConceptBackground />
            <StatusBar backgroundColor="transparent" />
            <AppBar backgroundColor="transparent">{t('common.setting')}</AppBar>
            {/* 二级菜单必须可滚动：分类较多时（尤其横屏矮屏）内容会超出一屏，
                旧实现直接堆在 SafeAreaView 里导致下半部分看不到也滚不动。 */}
            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {groups.map(group => (
                    <React.Fragment key={group.key}>
                        <ListItemHeader>{group.title}</ListItemHeader>
                        {group.entries.map(renderEntry)}
                    </React.Fragment>
                ))}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            width: '100%',
            flex: 1,
        },
        scroll: {
            flex: 1,
        },
        scrollContent: {
            // 底部留出呼吸位，避免最后一项贴到屏幕底
            paddingBottom: rpx(40),
            // 让内容不足一屏时背景色仍铺满
            flexGrow: 1,
            // 宽屏下限宽居中：设置项不再横穿 1280dp
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
    }),
);
