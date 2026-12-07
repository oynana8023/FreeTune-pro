import Checkbox from "@ft/base/checkbox";
import Icon from "@ft/base/icon";
import ThemeText from "@ft/base/themeText";
import useColors from "@ft/hooks/useColors";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import {
    downloadAndInstallApk,
    installPreparedApk,
    isApkInstallAvailable,
} from "@ft/utils/appInstaller";
import { errorLog } from "@ft/utils/log";
import openUrl from "@ft/utils/openUrl";
import PersistStatus from "@ft/utils/persistStatus";
import rpx, { vh , responsiveStyles } from "@ft/utils/rpx";
import * as Clipboard from "expo-clipboard";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ScrollView, TouchableOpacity } from "react-native-gesture-handler";

import { hideDialog } from "../useDialog";


import Dialog from "./base";


interface IDownloadDialogProps {
    version: string;
    content: string[];
    fromUrl: string;
    backUrl?: string;
    /** 应用内直链下载 APK（Android 支持时显示「立即下载并安装」） */
    apkUrl?: string;
    /** APK 候选下载源（官方 + 加速镜像，按顺序自动回退） */
    apkUrls?: string[];
}

type InstallState =
    | { phase: "idle" }
    | { phase: "downloading"; percent: number }
    | { phase: "installing" }
    | { phase: "needPermission"; filePath: string }
    | { phase: "error"; message: string };

export default function DownloadDialog(props: IDownloadDialogProps) {
    const { content, fromUrl, backUrl, version, apkUrl, apkUrls } = props;
    // 候选源：优先用完整列表，退化到单 url
    const candidates = apkUrls?.length ? apkUrls : apkUrl ? [apkUrl] : [];
    const [skipState, setSkipState] = useState(false);
    const [install, setInstall] = useState<InstallState>({ phase: "idle" });

    const { t } = useI18N();
    const colors = useColors();

    // 统一走概念色板：深/浅色主题自动跟随，不再手写暖色十六进制
    const palette = useConceptPalette();
    const heroBg = palette.accentSoft;
    const heroTitleColor = palette.text;
    const heroSubColor = palette.textSecondary;
    const versionColor = palette.accent;

    const canInlineInstall = isApkInstallAvailable && candidates.length > 0;

    const rememberSkip = () => {
        if (skipState) {
            PersistStatus.set("app.skipVersion", version);
        }
    };

    const startDownload = async () => {
        if (!candidates.length || install.phase === "downloading") return;
        setInstall({ phase: "downloading", percent: 0 });
        try {
            const result = await downloadAndInstallApk({
                url: candidates[0] ?? '',
                apkUrls: candidates,
                onProgress: p =>
                    setInstall({ phase: "downloading", percent: p.percent }),
            });
            if (result.needInstallPermission) {
                // 记住已下载路径：用户去开权限回来后可直接安装，不再重下
                setInstall({
                    phase: "needPermission",
                    filePath: result.filePath,
                });
            } else if (result.installLaunched) {
                setInstall({ phase: "installing" });
            } else {
                setInstall({ phase: "idle" });
            }
        } catch (e: any) {
            errorLog("应用内更新失败", e);
            setInstall({
                phase: "error",
                message: e?.message ?? t("download.failDownload"),
            });
        }
    };

    // 已下载、仅缺权限时：直接调起安装，不再重新下载
    const retryInstall = async (filePath: string) => {
        setInstall({ phase: "installing" });
        try {
            // 传入候选源，安装前会用元数据 + ZIP 结构再校验一次，残缺包直接拦下
            const result = await installPreparedApk(filePath, candidates);
            if (result.needInstallPermission) {
                setInstall({ phase: "needPermission", filePath });
            } else {
                setInstall({ phase: "installing" });
            }
        } catch (e: any) {
            errorLog("安装已下载包失败", e);
            setInstall({
                phase: "error",
                message: e?.message ?? t("download.failInstall"),
            });
        }
    };

    const isBusy =
        install.phase === "downloading" || install.phase === "installing";

    const primaryLabel = (() => {
        switch (install.phase) {
        case "downloading":
            return t("download.downloading", { percent: install.percent });
        case "installing":
            return t("download.installing");
        case "needPermission":
            return t("download.done");
        case "error":
            return t("download.retry");
        default:
            return t("download.start");
        }
    })();

    const onPrimaryPress = () => {
        if (install.phase === "needPermission") {
            retryInstall(install.filePath);
        } else if (install.phase === "error") {
            startDownload();
        } else {
            startDownload();
        }
    };

    return (
        <Dialog
            onDismiss={() => {
                rememberSkip();
                hideDialog();
            }}>
            {/* 顶部醒目头图 */}
            <View style={[style.hero, { backgroundColor: heroBg }]}>
                <View style={[style.heroIconWrap, { backgroundColor: palette.accent }]}>
                    <Icon name="arrow-down-tray" size={rpx(52)} color={palette.onAccent} />
                </View>
                <View style={style.heroText}>
                    <ThemeText style={[style.heroTitle, { color: heroTitleColor }]}>{t("download.newVersion")}</ThemeText>
                    <View style={style.versionBadge}>
                        <ThemeText style={[style.versionText, { color: versionColor }]}>v{version}</ThemeText>
                    </View>
                </View>
                <ThemeText style={[style.heroSub, { color: heroSubColor }]}>{t("download.newVersionSub")}</ThemeText>
            </View>

            {/* 更新日志：独立滚动区，不与任何按钮共用容器 */}
            <ScrollView style={style.logScroll} showsVerticalScrollIndicator>
                {content?.map?.((line, i) => (
                    <View key={`${i}-${line}`} style={style.logRow}>
                        <View style={[style.logDot, { backgroundColor: palette.accent }]} />
                        <ThemeText style={[style.logText, { color: colors.text }]}>{line}</ThemeText>
                    </View>
                ))}
            </ScrollView>

            {/* 底部操作区：普通 View，避免 Dialog.Actions 的固定高度导致重叠 */}
            <View style={style.footer}>
                {canInlineInstall ? (
                    <>
                        <TouchableOpacity
                            style={[style.primaryButton, { backgroundColor: palette.accent }]}
                            disabled={isBusy}
                            onPress={onPrimaryPress}>
                            <ThemeText style={[style.primaryButtonText, { color: palette.onAccent }]}>
                                {primaryLabel}
                            </ThemeText>
                        </TouchableOpacity>
                        {install.phase === "downloading" && (
                            <View style={style.progressTrack}>
                                <View
                                    style={[
                                        style.progressFill,
                                        { backgroundColor: palette.accent },
                                        { width: `${install.percent}%` },
                                    ]}
                                />
                            </View>
                        )}
                        {install.phase === "needPermission" && (
                            <ThemeText style={[style.hintText, { color: colors.textSecondary }]}>
                                {t("download.permissionHint")}
                            </ThemeText>
                        )}
                        {install.phase === "error" && (
                            <ThemeText style={[style.errorText, { color: palette.warn }]} numberOfLines={2}>
                                {install.message}
                            </ThemeText>
                        )}
                    </>
                ) : null}

                <View style={style.secondaryRow}>
                    <TouchableOpacity
                        style={style.skipGroup}
                        onPress={() => setSkipState(s => !s)}>
                        <Checkbox checked={skipState} />
                        <ThemeText style={[style.checkboxHint, { color: colors.textSecondary }]}>
                            {t("dialog.downloadDialog.skipThisVersion")}
                        </ThemeText>
                    </TouchableOpacity>
                    <View style={style.linkGroup}>
                        <TouchableOpacity
                            onPress={() => {
                                hideDialog();
                                rememberSkip();
                            }}>
                            <ThemeText style={[style.linkText, { color: colors.textSecondary }]}>
                                {t("common.cancel")}
                            </ThemeText>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={style.linkGap}
                            onPress={() => {
                                PersistStatus.set("app.skipVersion", undefined);
                                openUrl(fromUrl);
                                Clipboard.setStringAsync(fromUrl);
                            }}>
                            <ThemeText style={[style.linkText, { color: colors.textSecondary }]}>
                                {t("dialog.downloadDialog.downloadUsingBrowser")}
                            </ThemeText>
                        </TouchableOpacity>
                        {backUrl ? (
                            <TouchableOpacity
                                style={style.linkGap}
                                onPress={() => {
                                    PersistStatus.set("app.skipVersion", undefined);
                                    openUrl(backUrl);
                                    Clipboard.setStringAsync(backUrl);
                                }}>
                                <ThemeText style={[style.linkText, { color: colors.textSecondary }]}>
                                    {t("dialog.downloadDialog.backupUrl")}
                                </ThemeText>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                </View>
            </View>
        </Dialog>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    hero: {
        paddingHorizontal: rpx(32),
        paddingTop: rpx(32),
        paddingBottom: rpx(24),
        borderTopLeftRadius: rpx(24),
        borderTopRightRadius: rpx(24),
    },
    heroIconWrap: {
        width: rpx(84),
        height: rpx(84),
        borderRadius: rpx(24),
        alignItems: "center",
        justifyContent: "center",
        marginBottom: rpx(18),
    },
    heroText: {
        flexDirection: "row",
        alignItems: "center",
    },
    heroTitle: {
        fontSize: rpx(40),
        fontWeight: "800",
    },
    versionBadge: {
        marginLeft: rpx(16),
        paddingHorizontal: rpx(14),
        paddingVertical: rpx(4),
        borderRadius: rpx(20),
        backgroundColor: "rgba(232,96,60,0.16)",
    },
    versionText: {
        fontSize: rpx(22),
        fontWeight: "700",
    },
    heroSub: {
        fontSize: rpx(22),
        marginTop: rpx(8),
    },
    logScroll: {
        maxHeight: vh(30),
        paddingHorizontal: rpx(32),
        paddingTop: rpx(20),
    },
    logRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        marginBottom: rpx(16),
    },
    logDot: {
        width: rpx(10),
        height: rpx(10),
        borderRadius: rpx(5),
        marginTop: rpx(11),
        marginRight: rpx(14),
    },
    logText: {
        flex: 1,
        fontSize: rpx(23),
        lineHeight: rpx(36),
    },
    footer: {
        paddingHorizontal: rpx(32),
        paddingTop: rpx(8),
        paddingBottom: rpx(28),
    },
    primaryButton: {
        borderRadius: rpx(16),
        paddingVertical: rpx(20),
        alignItems: "center",
    },
    primaryButtonText: {
        fontSize: rpx(26),
        fontWeight: "700",
    },
    progressTrack: {
        height: rpx(8),
        borderRadius: rpx(4),
        backgroundColor: "rgba(150,105,70,0.18)",
        overflow: "hidden",
        marginTop: rpx(12),
    },
    progressFill: {
        height: "100%",
    },
    hintText: {
        fontSize: rpx(20),
        lineHeight: rpx(30),
        marginTop: rpx(12),
    },
    errorText: {
        fontSize: rpx(20),
        marginTop: rpx(12),
    },
    secondaryRow: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        marginTop: rpx(20),
    },
    skipGroup: {
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 0,
    },
    checkboxHint: {
        fontSize: rpx(20),
        marginLeft: rpx(10),
    },
    linkGroup: {
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 0,
    },
    linkGap: {
        marginLeft: rpx(20),
    },
    linkText: {
        fontSize: rpx(20),
    },
    }),
);
