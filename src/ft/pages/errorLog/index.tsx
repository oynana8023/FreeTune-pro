/**
 * 错误日志页
 *
 * 记录来自 `core/errorLog`（引擎在启动与 ErrorBoundary 处捕获）。本页只做展示：
 * 列表 → 点开看堆栈 → 复制报告；清空是唯一写操作。
 * 读盘在挂载时触发（引擎不把 store 读强塞进启动路径）。
 */
import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import Icon from "@ft/base/icon";
import StatusBar from "@ft/base/statusBar";
import ThemeText from "@ft/base/themeText";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import { showDialog } from "@ft/components/dialogs/useDialog";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import { FlashList } from "@shopify/flash-list";
import * as Clipboard from "expo-clipboard";
import React, { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { errorLog, useErrorRecords } from "@/core/errorLog";

import type { ErrorRecord } from "@/core/errorLog/types";


function useSourceLabel() {
    const { t } = useI18N();
    return (record: ErrorRecord) => {
        switch (record.source) {
        case "render":
            return t("errorLog.source.render");
        case "uncaught":
            return t("errorLog.source.uncaught");
        case "localData":
            return t("errorLog.source.localData");
        default:
            return record.source;
        }
    };
}


function formatTime(ts: number) {
    const d = new Date(ts);
    const pad = (n: number) => `${n}`.padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}


function RecordCard({ record }: { record: ErrorRecord }) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const sourceLabel = useSourceLabel();
    const [expanded, setExpanded] = useState(false);

    const onCopy = async () => {
        const report = errorLog.formatReport(record.id);
        if (!report) {
            return;
        }
        await Clipboard.setStringAsync(report);
        Toast.success(t("errorLog.copied"));
    };

    return (
        <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.divider }]}>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${sourceLabel(record)} ${record.message}`}
                onPress={() => setExpanded(v => !v)}
                style={styles.cardHead}>
                <View style={styles.cardHeadText}>
                    <ThemeText style={[styles.sourceText, { color: palette.accent }]}>
                        {`${sourceLabel(record)} · ${formatTime(record.lastAt)}${record.count > 1 ? ` · ${t("errorLog.repeat", { count: record.count })}` : ""}`}
                    </ThemeText>
                    <ThemeText numberOfLines={expanded ? undefined : 2} style={[styles.messageText, { color: palette.text }]}>
                        {record.message || record.name}
                    </ThemeText>
                    {record.route ? (
                        <ThemeText style={[styles.routeText, { color: palette.textTertiary }]}>
                            {record.route}
                        </ThemeText>
                    ) : null}
                </View>
                <Icon name="arrow-down-tray" size={rpx(28)} color={palette.textTertiary} />
            </Pressable>
            {expanded ? (
                <ScrollView style={[styles.stackBox, { backgroundColor: palette.surfaceMuted }]} nestedScrollEnabled>
                    <ThemeText style={[styles.stackText, { color: palette.textSecondary }]}>
                        {record.stack || record.componentStack || record.name}
                    </ThemeText>
                </ScrollView>
            ) : null}
            <View style={styles.cardActions}>
                <Pressable accessibilityRole="button" accessibilityLabel={t("errorLog.copy")} onPress={onCopy} hitSlop={8}>
                    <ThemeText style={{ fontSize: rpx(24), color: palette.accent }}>{t("errorLog.copy")}</ThemeText>
                </Pressable>
            </View>
        </View>
    );
}


export default function ErrorLogPage() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const records = useErrorRecords();

    useEffect(() => {
        // 读盘一次，把历史记录灌进 atom
        errorLog.getRecords();
    }, []);

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar
                menu={records.length ? [{
                    icon: "trash-outline",
                    title: t("errorLog.clear"),
                    onPress() {
                        showDialog("SimpleDialog", {
                            title: t("errorLog.clear"),
                            content: t("errorLog.clearConfirm"),
                            onOk: () => errorLog.clear(),
                        });
                    },
                }] : undefined}>
                {t("errorLog.title")}
            </AppBar>
            <View style={styles.wrapper}>
                <FlashList
                    data={records}
                    keyExtractor={record => record.id}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => <RecordCard record={item} />}
                    ListEmptyComponent={(
                        <View style={styles.emptyBox}>
                            <Icon name="check-circle-outline" size={rpx(56)} color={palette.textTertiary} />
                            <ThemeText style={[styles.emptyText, { color: palette.textSecondary }]}>
                                {t("errorLog.empty")}
                            </ThemeText>
                        </View>
                    )}
                />
            </View>
        </VerticalSafeAreaView>
    );
}


const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        flex: 1,
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    listContent: {
        paddingHorizontal: rpx(24),
        paddingBottom: rpx(24),
    },
    card: {
        borderRadius: rpx(16),
        borderWidth: StyleSheet.hairlineWidth,
        padding: rpx(20),
        marginTop: rpx(16),
    },
    cardHead: {
        flexDirection: "row",
        alignItems: "flex-start",
    },
    cardHeadText: {
        flex: 1,
        marginRight: rpx(12),
    },
    sourceText: {
        fontSize: rpx(22),
    },
    messageText: {
        fontSize: rpx(26),
        marginTop: rpx(8),
        lineHeight: rpx(36),
    },
    routeText: {
        fontSize: rpx(20),
        marginTop: rpx(6),
    },
    stackBox: {
        maxHeight: rpx(360),
        borderRadius: rpx(12),
        padding: rpx(16),
        marginTop: rpx(12),
    },
    stackText: {
        fontSize: rpx(20),
        lineHeight: rpx(30),
    },
    cardActions: {
        flexDirection: "row",
        justifyContent: "flex-end",
        marginTop: rpx(12),
    },
    emptyBox: {
        alignItems: "center",
        paddingTop: rpx(140),
    },
    emptyText: {
        marginTop: rpx(16),
        fontSize: rpx(26),
    },
    }),
);
