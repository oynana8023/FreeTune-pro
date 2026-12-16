/**
 * 恢复结果页
 *
 * 引擎 `core/backup` 的恢复是**逐段执行、互不回滚**的，所以结果必须逐段交代：
 * 成功给出计数，没这段就说没有，失败就给出原因——不再用一句 Toast 盖住部分失败。
 */
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import Icon from "@ft/base/icon";
import StatusBar from "@ft/base/statusBar";
import ThemeText from "@ft/base/themeText";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate, useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useMemo } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { classifyRestoreResult } from "@/core/backup";

import type { RestoreBackupResult, RestoreSectionOutcome } from "@/core/backup";


type SectionKey = "musicSheets" | "starredPlaylists" | "plugins" | "mediaMeta" | "settings";

const SECTION_ORDER: SectionKey[] = [
    "musicSheets",
    "starredPlaylists",
    "plugins",
    "mediaMeta",
    "settings",
];

/** 每段的计数文案；文案里只用真实返回的数字，不做估算 */
function useSectionText() {
    const { t } = useI18N();
    return (key: SectionKey, outcome: RestoreSectionOutcome<any>): string => {
        if (outcome.status === "skipped") {
            return outcome.reason === "absent"
                ? t("restoreResult.status.absent")
                : t("restoreResult.status.notSelected");
        }
        if (outcome.status === "failed") {
            return t("restoreResult.status.failed", {
                reason: outcome.errorCode ?? outcome.message,
            });
        }
        const c = outcome.counts;
        switch (key) {
        case "musicSheets":
            return t("restoreResult.count.musicSheets", {
                created: c.localPlaylistsCreated,
                added: c.musicAdded,
                dup: c.musicDuplicatesSkipped + c.invalidPlaylistsSkipped,
            });
        case "starredPlaylists":
            return t("restoreResult.count.starred", {
                added: c.starredAdded,
                skipped: c.starredSkipped + c.invalidStarredSkipped,
            });
        case "plugins":
            return t("restoreResult.count.plugins", {
                installed: c.pluginsInstalled,
                skipped: c.pluginsSkipped,
                subs: c.subscriptionsAdded,
            });
        case "mediaMeta":
            return t("restoreResult.count.mediaMeta", {
                upserted: c.upserted,
                skipped: c.skipped,
            });
        case "settings":
        default:
            return t("restoreResult.count.settings", {
                applied: c.applied,
                skipped: c.skipped,
            });
        }
    };
}


export default function RestoreResultPage() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const navigate = useNavigate();
    const { result } = useParams<"restore-result">();
    const sectionText = useSectionText();

    const verdict = useMemo(
        () => (result ? classifyRestoreResult(result) : "allFailed"),
        [result],
    );

    const rows = useMemo(() => {
        if (!result) {
            return [];
        }
        return SECTION_ORDER.map(key => ({
            key,
            title: t(`restoreResult.section.${key}`),
            text: sectionText(key, (result as RestoreBackupResult)[key]),
            failed: (result as RestoreBackupResult)[key].status === "failed",
        }));
    }, [result, sectionText, t]);

    const success = verdict !== "allFailed";

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{t("restoreResult.title")}</AppBar>
            <ScrollView style={styles.wrapper} contentContainerStyle={styles.content}>
                <View style={styles.hero}>
                    <Icon
                        name={success ? "check-circle-outline" : "exclamation-circle"}
                        size={rpx(64)}
                        color={success ? palette.success : palette.warn}
                    />
                    <ThemeText style={[styles.heroTitle, { color: palette.text }]}>
                        {success
                            ? verdict === "partial"
                                ? t("restoreResult.partial")
                                : t("restoreResult.success")
                            : t("restoreResult.failed")}
                    </ThemeText>
                </View>

                <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.divider }]}>
                    {rows.map(row => (
                        <View key={row.key} style={styles.row}>
                            <ThemeText style={[styles.rowTitle, { color: palette.text }]}>
                                {row.title}
                            </ThemeText>
                            <ThemeText
                                style={[
                                    styles.rowText,
                                    { color: row.failed ? palette.warn : palette.textSecondary },
                                ]}>
                                {row.text}
                            </ThemeText>
                        </View>
                    ))}
                </View>

                {result && result.localMediaIgnored > 0 ? (
                    <ThemeText style={[styles.note, { color: palette.textTertiary }]}>
                        {t("restoreResult.localIgnored", { count: result.localMediaIgnored })}
                    </ThemeText>
                ) : null}

                <Pressable hitSlop={8}
                    accessibilityRole="button"
                    onPress={() => navigate(ROUTE_PATH.SETTING, { type: "backup" })}
                    style={[styles.button, { backgroundColor: palette.accent }]}>
                    <ThemeText style={[styles.buttonText, { color: palette.onAccent }]}>
                        {t("restoreResult.done")}
                    </ThemeText>
                </Pressable>
            </ScrollView>
        </VerticalSafeAreaView>
    );
}


const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    content: {
        paddingHorizontal: rpx(24),
        paddingBottom: rpx(40),
    },
    hero: {
        alignItems: "center",
        paddingTop: rpx(48),
        paddingBottom: rpx(32),
        gap: rpx(16),
    },
    heroTitle: {
        fontSize: rpx(30),
        fontWeight: "600",
    },
    card: {
        borderRadius: rpx(16),
        borderWidth: StyleSheet.hairlineWidth,
        paddingVertical: rpx(8),
        paddingHorizontal: rpx(20),
    },
    row: {
        paddingVertical: rpx(16),
        gap: rpx(6),
    },
    rowTitle: {
        fontSize: rpx(26),
    },
    rowText: {
        fontSize: rpx(22),
        lineHeight: rpx(32),
    },
    note: {
        fontSize: rpx(22),
        lineHeight: rpx(32),
        marginTop: rpx(16),
    },
    button: {
        marginTop: rpx(32),
        height: rpx(88),
        borderRadius: rpx(44),
        alignItems: "center",
        justifyContent: "center",
    },
    buttonText: {
        fontSize: rpx(28),
        fontWeight: "600",
    },
    }),
);
