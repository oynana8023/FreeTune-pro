/**
 * 扩展包页（设置 → 扩展包）
 *
 * 主程序默认不带第三方音源；这里列出可下载的扩展，装完才会出现对应的账号入口。
 * 装 = 安装一个 kugou-lite 插件（源码从仓库 CDN 拉），卸 = 插件源码 + Cookie 一并清掉。
 */
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import Icon from "@ft/base/icon";
import StatusBar from "@ft/base/statusBar";
import ThemeText from "@ft/base/themeText";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import { showDialog } from "@ft/components/dialogs/useDialog";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { installExtension, uninstallExtension, useExtensionInstalled } from "@/ft/extensions/kugouLite";

export default function Extensions() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const navigate = useNavigate();
    const installed = useExtensionInstalled();
    const [busy, setBusy] = useState(false);

    const handleInstall = useCallback(async () => {
        setBusy(true);
        try {
            const result = await installExtension();
            Toast.success(result.message);
        } catch (error) {
            Toast.warn((error as Error).message);
        } finally {
            setBusy(false);
        }
    }, []);

    const handleUninstall = useCallback(() => {
        showDialog("SimpleDialog", {
            title: t("kugouExt.name"),
            content: t("kugouExt.uninstall"),
            onOk: async () => {
                setBusy(true);
                try {
                    await uninstallExtension();
                    Toast.success(t("kugouExt.notInstalled"));
                } catch (error) {
                    Toast.warn((error as Error).message);
                } finally {
                    setBusy(false);
                }
            },
        });
    }, [t]);

    return (
        <VerticalSafeAreaView>
            <StatusBar />
            <ConceptBackground />
            <AppBar>{t("kugouExt.title")}</AppBar>
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={[styles.card, { backgroundColor: palette.surfaceGlass }]}>
                    <View style={styles.header}>
                        <View style={[styles.iconBox, { backgroundColor: palette.accentSoft }]}>
                            <Icon name="musical-note" size={22} color={palette.accent} />
                        </View>
                        <View style={styles.headerText}>
                            <ThemeText style={styles.name}>{t("kugouExt.name")}</ThemeText>
                            <ThemeText style={[styles.state, { color: installed ? palette.success : palette.textTertiary }]}>
                                {installed ? t("kugouExt.installed") : t("kugouExt.notInstalled")}
                            </ThemeText>
                        </View>
                    </View>

                    <ThemeText style={[styles.desc, { color: palette.textSecondary }]}>
                        {t("kugouExt.desc")}
                    </ThemeText>

                    {installed ? (
                        <View style={styles.actions}>
                            <Pressable
                                onPress={() => navigate(ROUTE_PATH.KUGOU_ACCOUNT)}
                                style={[styles.primaryBtn, { backgroundColor: palette.accent }]}>
                                <ThemeText style={styles.primaryText}>{t("kugouExt.account")}</ThemeText>
                            </Pressable>
                            <Pressable
                                disabled={busy}
                                onPress={handleUninstall}
                                style={[styles.secondaryBtn, { borderColor: palette.divider }]}>
                                <ThemeText style={styles.secondaryText}>{t("kugouExt.uninstall")}</ThemeText>
                            </Pressable>
                        </View>
                    ) : (
                        <Pressable
                            disabled={busy}
                            onPress={handleInstall}
                            style={[styles.primaryBtn, { backgroundColor: palette.accent, opacity: busy ? 0.6 : 1 }]}>
                            {busy ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <ThemeText style={styles.primaryText}>{t("kugouExt.install")}</ThemeText>
                            )}
                        </Pressable>
                    )}

                    {installed ? (
                        <Pressable disabled={busy} onPress={handleInstall}>
                            <ThemeText style={[styles.link, { color: palette.accent }]}>
                                {t("kugouExt.reinstall")}
                            </ThemeText>
                        </Pressable>
                    ) : null}
                </View>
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
            width: "100%",
            alignSelf: "center",
        },
        card: {
            borderRadius: rpx(28),
            padding: rpx(28),
            gap: rpx(20),
        },
        header: {
            flexDirection: "row",
            alignItems: "center",
            gap: rpx(20),
        },
        iconBox: {
            width: rpx(72),
            height: rpx(72),
            borderRadius: rpx(20),
            alignItems: "center",
            justifyContent: "center",
        },
        headerText: {
            flex: 1,
            gap: rpx(6),
        },
        name: {
            fontSize: rpx(32),
            fontWeight: "600",
        },
        state: {
            fontSize: rpx(22),
        },
        desc: {
            fontSize: rpx(24),
            lineHeight: rpx(38),
        },
        actions: {
            gap: rpx(16),
        },
        primaryBtn: {
            height: rpx(84),
            borderRadius: rpx(20),
            alignItems: "center",
            justifyContent: "center",
        },
        primaryText: {
            color: "#FFFFFF",
            fontSize: rpx(28),
            fontWeight: "600",
        },
        secondaryBtn: {
            height: rpx(76),
            borderRadius: rpx(18),
            borderWidth: StyleSheet.hairlineWidth,
            alignItems: "center",
            justifyContent: "center",
        },
        secondaryText: {
            fontSize: rpx(26),
        },
        link: {
            fontSize: rpx(24),
            textAlign: "center",
        },
    }),
);
