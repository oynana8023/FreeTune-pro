import ConceptBackground from '@ft/base/conceptBackground';
import Divider from '@ft/base/divider';
import { IIconName } from '@ft/base/icon';
import ListItem from '@ft/base/listItem';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { showPanel } from '@ft/components/panels/usePanel';
import { useI18N } from '@ft/i18n';
import NativeUtils from '@ft/native/utils';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import promptAppUpdate from '@ft/utils/appUpdatePrompt';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import timeformat from '@ft/utils/timeformat';
import {
    DrawerContentComponentProps,
    DrawerContentScrollView,
} from '@react-navigation/drawer';
import React, { memo } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';
import {
    default as DeviceInfo,
    default as deviceInfoModule,
} from 'react-native-device-info';

import TrackPlayer from '@/compat/trackPlayer';
import { useSleepRemainingSeconds } from '@/core/sleepTimer';
import { useExtensionInstalled } from '@/ft/extensions/kugouLite';

const ITEM_HEIGHT = rpx(108);

interface ISettingOptions {
    icon: IIconName;
    title: string;
    onPress?: () => void;
}

function HomeDrawer(props: DrawerContentComponentProps) {
    const navigate = useNavigate();
    function navigateToSetting(settingType: string) {
        navigate(ROUTE_PATH.SETTING, {
            type: settingType,
        });
    }

    const { t, getSupportedLanguages, getLanguage, setLanguage } = useI18N();
    const kugouInstalled = useExtensionInstalled();

    const basicSetting: ISettingOptions[] = [
        {
            icon: 'cog-8-tooth',
            title: t('sidebar.basicSettings'),
            onPress: () => {
                navigateToSetting('basic');
            },
        },
        {
            icon: 'javascript',
            title: t('sidebar.pluginManagement'),
            onPress: () => {
                navigateToSetting('plugin');
            },
        },
        {
            icon: 't-shirt-outline',
            title: t('sidebar.themeSettings'),
            onPress: () => {
                navigateToSetting('theme');
            },
        },
    ];

    if (kugouInstalled) {
        basicSetting.push({
            icon: 'musical-note',
            title: t('setting.kugouAccount'),
            onPress: () => {
                navigate(ROUTE_PATH.KUGOU_ACCOUNT);
            },
        });
    }

    const otherSetting: ISettingOptions[] = [
        {
            icon: 'crosshair',
            title: t('errorLog.title'),
            onPress: () => {
                navigate(ROUTE_PATH.ERROR_LOG);
            },
        },
        {
            icon: 'circle-stack',
            title: t('sidebar.backupAndResume'),
            onPress: () => {
                navigateToSetting('backup');
            },
        },
        {
            icon: 'shield-keyhole-outline',
            title: t('privacy.title'),
            onPress: () => {
                navigate(ROUTE_PATH.PRIVACY);
            },
        },
    ];

    if (Platform.OS === 'android') {
        otherSetting.push({
            icon: 'shield-keyhole-outline',
            title: t('sidebar.permissionManagement'),
            onPress: () => {
                navigate(ROUTE_PATH.PERMISSIONS);
            },
        });
    }

    return (
        <>
            <ConceptBackground />
            <DrawerContentScrollView {...props} style={style.scrollWrapper}>
                <View style={style.header}>
                    <ThemeText fontSize="appbar" fontWeight="bold">
                        {DeviceInfo.getApplicationName()}
                    </ThemeText>
                    {/* <IconButton icon={'qrcode-scan'} size={rpx(36)} /> */}
                </View>
                <View style={style.card}>
                    <ListItem withHorizontalPadding heightType="smallest">
                        <ListItem.ListItemText
                            fontSize="subTitle"
                            fontWeight="bold"
                        >
                            {t('common.setting')}
                        </ListItem.ListItemText>
                    </ListItem>
                    {basicSetting.map((item, index) => (
                        <ListItem
                            withHorizontalPadding
                            key={'basic-setting-' + index}
                            onPress={item.onPress}
                        >
                            <ListItem.ListItemIcon
                                icon={item.icon}
                                width={rpx(48)}
                            />
                            <ListItem.Content title={item.title} />
                        </ListItem>
                    ))}
                </View>
                <View style={style.card}>
                    <ListItem withHorizontalPadding heightType="smallest">
                        <ListItem.ListItemText
                            fontSize="subTitle"
                            fontWeight="bold"
                        >
                            {t('common.other')}
                        </ListItem.ListItemText>
                    </ListItem>
                    <CountDownItem />
                    {otherSetting.map((item, index) => (
                        <ListItem
                            withHorizontalPadding
                            key={'other-setting-' + index}
                            onPress={item.onPress}
                        >
                            <ListItem.ListItemIcon
                                icon={item.icon}
                                width={rpx(48)}
                            />
                            <ListItem.Content title={item.title} />
                        </ListItem>
                    ))}
                    <ListItem
                        withHorizontalPadding
                        key="language"
                        onPress={() => {
                            showDialog('RadioDialog', {
                                content: getSupportedLanguages().map(item => ({
                                    title: item.name,
                                    value: item.locale,
                                    label: item.name,
                                })),
                                title: t('sidebar.languageSettings'),
                                onOk(value: string | number) {
                                    setLanguage(value as string);
                                },
                                defaultSelected: getLanguage().locale,
                            });
                        }}
                    >
                        <ListItem.ListItemIcon
                            icon="language"
                            width={rpx(48)}
                        />
                        <ListItem.Content
                            title={t('sidebar.languageSettings')}
                        />
                        <ListItem.ListItemText
                            fontSize="subTitle"
                            position="right"
                        >
                            {getLanguage().name}
                        </ListItem.ListItemText>
                    </ListItem>
                </View>

                <View style={style.card}>
                    <ListItem withHorizontalPadding heightType="smallest">
                        <ListItem.ListItemText
                            fontSize="subTitle"
                            fontWeight="bold"
                        >
                            {t('common.software')}
                        </ListItem.ListItemText>
                    </ListItem>

                    {/* 版本号常驻展示；点击真的去查 GitHub Releases（失败/无新版都会给明确反馈） */}
                    <ListItem
                        withHorizontalPadding
                        key={'update'}
                        onPress={() =>
                            void promptAppUpdate(deviceInfoModule.getVersion())
                        }
                    >
                        <ListItem.ListItemIcon
                            icon={'arrow-path'}
                            width={rpx(48)}
                        />
                        <ListItem.Content title={t('sidebar.checkUpdate')} />
                        <ListItem.ListItemText
                            position="right"
                            fontSize="subTitle"
                        >
                            {`${t(
                                'sidebar.currentVersion',
                            )}${deviceInfoModule.getVersion()}`}
                        </ListItem.ListItemText>
                    </ListItem>
                    <ListItem
                        withHorizontalPadding
                        key={'about'}
                        onPress={() => {
                            navigateToSetting('about');
                        }}
                    >
                        <ListItem.ListItemIcon
                            icon={'information-circle'}
                            width={rpx(48)}
                        />
                        <ListItem.Content
                            title={`${t(
                                'common.about',
                            )} ${deviceInfoModule.getApplicationName()}`}
                        />
                    </ListItem>
                </View>

                <Divider />
                <ListItem
                    withHorizontalPadding
                    onPress={() => {
                        // 仅安卓生效
                        BackHandler.exitApp();
                    }}
                >
                    <ListItem.ListItemIcon
                        icon={'home-outline'}
                        width={rpx(48)}
                    />
                    <ListItem.Content title={t('sidebar.backToDesktop')} />
                </ListItem>
                <ListItem
                    withHorizontalPadding
                    onPress={async () => {
                        await TrackPlayer.reset();
                        NativeUtils.exitApp();
                    }}
                >
                    <ListItem.ListItemIcon
                        icon={'power-outline'}
                        width={rpx(48)}
                    />
                    <ListItem.Content title={t('sidebar.exitApp')} />
                </ListItem>
            </DrawerContentScrollView>
        </>
    );
}

export default memo(HomeDrawer, () => true);

const style = responsiveStyles(() =>
    StyleSheet.create({
        scrollWrapper: {
            paddingTop: rpx(12),
        },

        header: {
            height: rpx(120),
            width: '100%',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginLeft: rpx(24),
        },
        card: {
            marginBottom: rpx(24),
        },
        cardContent: {
            paddingHorizontal: 0,
        },

        /** 倒计时 */
        countDownText: {
            height: ITEM_HEIGHT,
            textAlignVertical: 'center',
        },
    }),
);

function CountDownItemInner() {
    const countDown = useSleepRemainingSeconds();
    const { t } = useI18N();

    return (
        <ListItem
            withHorizontalPadding
            onPress={() => {
                showPanel('TimingClose');
            }}
        >
            <ListItem.ListItemIcon icon="alarm-outline" width={rpx(48)} />
            <ListItem.Content title={t('sidebar.scheduleClose')} />
            <ListItem.ListItemText position="right" fontSize="subTitle">
                {countDown ? timeformat(countDown) : ''}
            </ListItem.ListItemText>
        </ListItem>
    );
}

const CountDownItem = memo(CountDownItemInner, () => true);
