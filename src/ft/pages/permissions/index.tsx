import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import ListItem from '@ft/base/listItem';
import StatusBar from '@ft/base/statusBar';
import ThemeSwitch from '@ft/base/switch';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { useI18N } from '@ft/i18n';
import NativeUtils from '@ft/native/utils';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { maybeShowOnboarding } from '@/ft/components/onboarding/state';
import { openGate, probeGate } from '@/ft/core/gates';
import { floatingLyric } from '@/native/floatingLyric';

type IPermissionTypes =
    | 'floatingWindow'
    | 'fileStorage'
    | 'notification'
    | 'battery';

export default function Permissions() {
    const appState = useRef(AppState.currentState);
    const [permissions, setPermissions] = useState<
        Record<IPermissionTypes, boolean>
    >({
        floatingWindow: false,
        fileStorage: false,
        notification: false,
        // 电池优化白名单：true = 已放行
        battery: false,
    });
    const { t } = useI18N();

    async function checkPermission(type?: IPermissionTypes) {
        let newPermission = {
            ...permissions,
        };
        if (!type || type === 'floatingWindow') {
            const hasPermission = await floatingLyric.hasOverlayPermission();
            newPermission.floatingWindow = hasPermission;
        }
        if (!type || type === 'fileStorage') {
            const hasPermission = await NativeUtils.checkStoragePermission();
            newPermission.fileStorage = hasPermission;
        }
        if (!type || type === 'notification') {
            newPermission.notification =
                (await probeGate('notification')) === 'ok';
        }
        if (!type || type === 'battery') {
            newPermission.battery = (await probeGate('battery')) === 'ok';
        }

        setPermissions(newPermission);
    }

    useEffect(() => {
        checkPermission();
        const subscription = AppState.addEventListener(
            'change',
            nextAppState => {
                if (
                    appState.current?.match(/inactive|background/) &&
                    nextAppState === 'active'
                ) {
                    checkPermission();
                }

                appState.current = nextAppState;
            },
        );

        return () => {
            subscription.remove();
        };
        // 只在挂载时订阅一次前后台切换；checkPermission 内部读取的是 hook 实时状态，
        // 放进依赖会让每次权限变化都重新订阅 AppState
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{t('permissionSetting.title')}</AppBar>
            <View style={styles.column}>
                <ThemeText style={styles.description}>
                    {t('permissionSetting.description')}
                </ThemeText>
                <ListItem
                    withHorizontalPadding
                    heightType="big"
                    onPress={() => {
                        maybeShowOnboarding();
                    }}
                >
                    <ListItem.Content
                        title={t('onboarding.title')}
                        description={t('onboarding.subtitle')}
                    />
                </ListItem>
                <ListItem
                    withHorizontalPadding
                    heightType="big"
                    onPress={() => {
                        void openGate('battery', 'manual', {
                            respectFrequency: false,
                        });
                    }}
                >
                    <ListItem.Content
                        title={t('gate.battery.title')}
                        description={t('gate.battery.desc')}
                    />
                    <ThemeSwitch value={permissions.battery} />
                </ListItem>
                <ListItem
                    withHorizontalPadding
                    heightType="big"
                    onPress={() => {
                        void openGate('notification', 'manual', {
                            respectFrequency: false,
                        });
                    }}
                >
                    <ListItem.Content
                        title={t('gate.notification.title')}
                        description={t('gate.notification.desc')}
                    />
                    <ThemeSwitch value={permissions.notification} />
                </ListItem>
                <ListItem
                    withHorizontalPadding
                    heightType="big"
                    onPress={() => {
                        floatingLyric.requestOverlayPermission();
                    }}
                >
                    <ListItem.Content
                        title={t('permissionSetting.floatWindowPermission')}
                        description={t(
                            'permissionSetting.floatWindowPermissionDescription',
                        )}
                    />
                    <ThemeSwitch value={permissions.floatingWindow} />
                </ListItem>
                <ListItem
                    withHorizontalPadding
                    heightType="big"
                    onPress={() => {
                        NativeUtils.requestStoragePermission();
                    }}
                >
                    <ListItem.Content
                        title={t('permissionSetting.fileReadWritePermission')}
                        description={t(
                            'permissionSetting.fileReadWritePermissionDescription',
                        )}
                    />
                    <ThemeSwitch value={permissions.fileStorage} />
                </ListItem>
            </View>
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        /** 宽屏下限宽居中：两行权限开关不横穿整屏 */
        column: {
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        description: {
            width: '100%',
            paddingHorizontal: rpx(24),
            marginVertical: rpx(36),
        },
    }),
);
