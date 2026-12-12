/**
 * 扩展包页（设置 → 扩展包）
 *
 * 主程序默认不带任何第三方音源；这里列出可下载的扩展包，装完才出现对应能力。
 * 装 = 从网络拉插件源码安装（主程序不内置源码），卸 = 插件源码 + 登录凭据一并清掉。
 */
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import Icon from '@ft/base/icon';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';

import {
    installPackage,
    uninstallPackage,
    usePackageInstalled,
} from '@/ft/extensions/installer';
import { EXTENSION_PACKAGES, ExtensionPackage } from '@/ft/extensions/registry';

function PackageCard({
    pkg,
    palette,
    onChanged,
}: {
    pkg: ExtensionPackage;
    palette: ReturnType<typeof useConceptPalette>;
    onChanged: () => void;
}) {
    const installed = usePackageInstalled(pkg.platform);
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    // 失败原因留在卡片上，不只弹一下 Toast：用户切个 App 回来就看不到原因了，
    // 于是只剩「按钮一直在转」这种无从判断的现象。
    const [error, setError] = useState('');

    const handleInstall = useCallback(async () => {
        setBusy(true);
        setError('');
        try {
            const result = await installPackage(pkg);
            Toast.success(result.message);
            onChanged();
        } catch (err) {
            setError((err as Error).message || '下载失败');
        } finally {
            setBusy(false);
        }
    }, [onChanged, pkg]);

    const handleUninstall = useCallback(() => {
        showDialog('SimpleDialog', {
            title: pkg.name,
            content: '卸载会删除插件源码、登录凭据与本地变量，确定卸载吗？',
            onOk: async () => {
                setBusy(true);
                try {
                    await uninstallPackage(pkg);
                    Toast.success(`${pkg.name} 已卸载，未保留任何数据`);
                    onChanged();
                } catch (error) {
                    setError((error as Error).message);
                } finally {
                    setBusy(false);
                }
            },
        });
    }, [onChanged, pkg]);

    return (
        <View style={[styles.card, { backgroundColor: palette.surfaceGlass }]}>
            <View style={styles.header}>
                <View
                    style={[
                        styles.iconBox,
                        { backgroundColor: palette.accentSoft },
                    ]}
                >
                    <Icon
                        name="musical-note"
                        size={22}
                        color={palette.accent}
                    />
                </View>
                <View style={styles.headerText}>
                    <ThemeText style={styles.name}>{pkg.name}</ThemeText>
                    <ThemeText
                        style={[
                            styles.state,
                            {
                                color: installed
                                    ? palette.success
                                    : palette.textTertiary,
                            },
                        ]}
                    >
                        {installed ? `已安装 · v${pkg.version}` : '未安装'}
                    </ThemeText>
                </View>
            </View>

            <ThemeText style={[styles.desc, { color: palette.textSecondary }]}>
                {pkg.desc}
            </ThemeText>
            <View style={styles.tags}>
                {pkg.abilities.map(item => (
                    <View
                        key={item}
                        style={[
                            styles.tag,
                            {
                                borderColor: palette.divider,
                                backgroundColor: palette.accentSoft,
                            },
                        ]}
                    >
                        <ThemeText
                            style={[
                                styles.tagText,
                                { color: palette.textSecondary },
                            ]}
                        >
                            {item}
                        </ThemeText>
                    </View>
                ))}
            </View>

            {installed ? (
                <View style={styles.actions}>
                    {pkg.accountRoute ? (
                        <Pressable
                            onPress={() => navigate(ROUTE_PATH.KUGOU_ACCOUNT)}
                            style={[
                                styles.primaryBtn,
                                { backgroundColor: palette.accent },
                            ]}
                        >
                            <ThemeText style={styles.primaryText}>
                                进入账号
                            </ThemeText>
                        </Pressable>
                    ) : null}
                    <Pressable
                        disabled={busy}
                        onPress={handleUninstall}
                        style={[
                            styles.secondaryBtn,
                            { borderColor: palette.divider },
                        ]}
                    >
                        <ThemeText style={styles.secondaryText}>
                            卸载（清除全部数据）
                        </ThemeText>
                    </Pressable>
                </View>
            ) : (
                <Pressable
                    disabled={busy}
                    onPress={handleInstall}
                    style={[
                        styles.primaryBtn,
                        {
                            backgroundColor: palette.accent,
                            opacity: busy ? 0.6 : 1,
                        },
                    ]}
                >
                    {busy ? (
                        <ActivityIndicator size="small" color="#fff" />
                    ) : (
                        <ThemeText style={styles.primaryText}>
                            下载并启用
                        </ThemeText>
                    )}
                </Pressable>
            )}

            {error ? (
                <ThemeText
                    style={[styles.errorText, { color: palette.textSecondary }]}
                >
                    下载失败：{error}（换个网络或稍后重试）
                </ThemeText>
            ) : null}
            {installed ? (
                <Pressable disabled={busy} onPress={handleInstall}>
                    <ThemeText style={[styles.link, { color: palette.accent }]}>
                        重新下载最新版
                    </ThemeText>
                </Pressable>
            ) : null}
        </View>
    );
}

export default function Extensions() {
    const palette = useConceptPalette();
    const [, forceRefresh] = useState(0);

    return (
        <VerticalSafeAreaView>
            <StatusBar />
            <ConceptBackground />
            <AppBar>扩展包</AppBar>
            <ScrollView
                contentContainerStyle={styles.content}
                showsVerticalScrollIndicator={false}
            >
                <ThemeText
                    style={[styles.tip, { color: palette.textTertiary }]}
                >
                    主程序不内置任何音源。下面每个包安装后才生效，卸载即彻底删除。
                </ThemeText>
                {EXTENSION_PACKAGES.map(pkg => (
                    <PackageCard
                        key={pkg.id}
                        pkg={pkg}
                        palette={palette}
                        onChanged={() => forceRefresh(v => v + 1)}
                    />
                ))}
            </ScrollView>
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        content: {
            paddingHorizontal: rpx(32),
            paddingTop: rpx(24),
            paddingBottom: rpx(60),
            gap: rpx(24),
            maxWidth: 900,
            width: '100%',
            alignSelf: 'center',
        },
        tip: {
            fontSize: rpx(22),
            lineHeight: rpx(34),
        },
        card: {
            borderRadius: rpx(28),
            padding: rpx(28),
            gap: rpx(20),
        },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: rpx(20),
        },
        iconBox: {
            width: rpx(72),
            height: rpx(72),
            borderRadius: rpx(20),
            alignItems: 'center',
            justifyContent: 'center',
        },
        headerText: {
            flex: 1,
            gap: rpx(6),
        },
        name: {
            fontSize: rpx(32),
            fontWeight: '600',
        },
        state: {
            fontSize: rpx(22),
        },
        desc: {
            fontSize: rpx(24),
            lineHeight: rpx(38),
        },
        tags: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: rpx(12),
        },
        tag: {
            paddingHorizontal: rpx(14),
            paddingVertical: rpx(6),
            borderRadius: rpx(10),
            borderWidth: StyleSheet.hairlineWidth,
        },
        tagText: {
            fontSize: rpx(20),
        },
        actions: {
            gap: rpx(16),
        },
        primaryBtn: {
            height: rpx(84),
            borderRadius: rpx(20),
            alignItems: 'center',
            justifyContent: 'center',
        },
        primaryText: {
            color: '#FFFFFF',
            fontSize: rpx(28),
            fontWeight: '600',
        },
        secondaryBtn: {
            height: rpx(76),
            borderRadius: rpx(18),
            borderWidth: StyleSheet.hairlineWidth,
            alignItems: 'center',
            justifyContent: 'center',
        },
        secondaryText: {
            fontSize: rpx(26),
        },
        errorText: {
            marginTop: rpx(12),
            fontSize: rpx(11),
            lineHeight: rpx(16),
        },
        link: {
            fontSize: rpx(24),
            textAlign: 'center',
        },
    }),
);
