/**
 * 扩展包页（设置 → 扩展包）
 *
 * 空壳原则：这里既不带源码，也不带任何预置下载地址。
 * 页面只负责两件事——展示已装/未装状态、给一个「导入」入口；
 * 具体怎么拿到包（本地 .js/.zip、作者给的仓库地址）由用户自己决定。
 * 卸载 = 插件源码 + 登录凭据 + 插件变量一并清掉。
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
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import pluginManager from '@/compat/pluginManager';
import {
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
    // 版本取已装插件的真实版本：用户自己导入的包可能比内置元信息描述更新
    const installedVersion = pluginManager.getByPlatform(pkg.platform)?.version;
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    /** 导入而不是下载：跳插件页，那里支持本地文件 / zip / 仓库地址三种导入 */
    const goImport = useCallback(() => {
        navigate(ROUTE_PATH.SETTING, { type: 'plugin' });
    }, [navigate]);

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
                } catch (err) {
                    setError((err as Error).message);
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
                        {installed
                            ? `已安装 · v${installedVersion ?? pkg.version}`
                            : '未安装'}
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
                <View style={styles.actions}>
                    <Pressable
                        onPress={goImport}
                        style={[
                            styles.primaryBtn,
                            { backgroundColor: palette.accent },
                        ]}
                    >
                        <ThemeText style={styles.primaryText}>
                            去导入扩展包
                        </ThemeText>
                    </Pressable>
                </View>
            )}

            {!installed ? (
                <ThemeText
                    style={[styles.tip, { color: palette.textTertiary }]}
                >
                    本应用不提供下载地址：把作者给的 .js / .zip
                    放进手机，或用作者仓库地址在插件页导入。
                </ThemeText>
            ) : null}

            {error ? (
                <ThemeText
                    style={[styles.errorText, { color: palette.textSecondary }]}
                >
                    操作失败：{error}
                </ThemeText>
            ) : null}
            {installed ? (
                <Pressable disabled={busy} onPress={goImport}>
                    <ThemeText style={[styles.link, { color: palette.accent }]}>
                        导入新版（覆盖安装）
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
                    主程序不内置任何音源，也不提供下载地址。扩展包由你自己获取并导入，装完才生效，卸载即彻底删除。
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
