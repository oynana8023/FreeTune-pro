/**
 * 运行日志页（原「错误日志」页）
 *
 * 展示 `core/sessionLog` 记录的本次会话全部操作与状态变化，并提供「导出日志」：
 * 生成一个 .txt 文件交给系统分享（不可分享时退回剪贴板）。
 * 记录只活在本进程内存：进 App 开始记，切后台不清空，进程被杀后才消失，不落盘。
 * 另提供「复制日志」：整份报告直接进剪贴板。
 */
import { CachesDirectoryPath, writeFile } from '@dr.pogodin/react-native-fs';
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import Icon from '@ft/base/icon';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { perfBaseline } from '@ft/core/perfBaseline';
import { getLastProbe, runPluginProbe } from '@ft/core/pluginProbe';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import { FlashList } from '@shopify/flash-list';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { diagnostics, ownerLabel } from '@/core/diagnostics';
import { errorLog } from '@/core/errorLog';
import { sessionLog } from '@/core/sessionLog';
import { appVersion, os } from '@/infra/device';

import type { SessionLogEntry } from '@/core/sessionLog';

/** 标签 → i18n key；未知标签原样显示，旧记录不会因此报错 */
const TAG_KEY: Record<string, string> = {
    app: 'sessionLog.tag.app',
    player: 'sessionLog.tag.player',
    playlist: 'sessionLog.tag.playlist',
    config: 'sessionLog.tag.config',
    ui: 'sessionLog.tag.ui',
    error: 'sessionLog.tag.error',
};

function formatTime(ts: number) {
    const d = new Date(ts);
    const pad = (n: number) => `${n}`.padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
        d.getHours(),
    )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function EntryRow({
    entry,
    label,
}: {
    entry: SessionLogEntry;
    label: (tag: string) => string;
}) {
    const palette = useConceptPalette();
    const isError = entry.tag === 'error';
    return (
        <View style={[styles.row, { borderColor: palette.divider }]}>
            <View style={styles.rowHead}>
                <ThemeText
                    style={[
                        styles.tag,
                        {
                            color: isError ? palette.warn : palette.accent,
                        },
                    ]}
                >
                    {`${label(entry.tag)} · ${formatTime(entry.at)}`}
                </ThemeText>
            </View>
            <ThemeText style={[styles.message, { color: palette.text }]}>
                {entry.message}
            </ThemeText>
        </View>
    );
}

export default function SessionLogPage() {
    const [probe, setProbe] = React.useState(() => getLastProbe());
    const [probing, setProbing] = React.useState(false);

    const { t } = useI18N();
    const onProbe = React.useCallback(async () => {
        setProbing(true);
        try {
            const report = await runPluginProbe();
            setProbe(report);
            Toast.success(
                t(report?.pass ? 'pluginCheck.pass' : 'pluginCheck.fail'),
            );
        } catch (e: unknown) {
            Toast.warn(String((e as Error | undefined)?.message || e));
        } finally {
            setProbing(false);
        }
    }, [t]);
    const palette = useConceptPalette();
    // 日志对象原地追加，靠订阅计数触发重渲染
    const [, setVersion] = useState(0);
    /** 查看哪一天的归档链路；未选则取最近一天 */
    const [spanDay, setSpanDay] = useState<string | null>(null);
    useEffect(() => sessionLog.subscribe(() => setVersion(v => v + 1)), []);
    useEffect(() => diagnostics.subscribe(() => setVersion(v => v + 1)), []);
    const entries = [...sessionLog.getEntries()].sort((a, b) => b.at - a.at);
    const diag = diagnostics.summary();
    const label = (tag: string) => {
        const key = TAG_KEY[tag];
        return key ? t(key as never) : tag;
    };

    const onCopy = async () => {
        try {
            await Clipboard.setStringAsync(
                sessionLog.formatReport({ version: appVersion, platform: os }),
            );
            Toast.success(t('sessionLog.copied'));
        } catch (e: unknown) {
            Toast.warn(
                t('sessionLog.copyFailed', {
                    reason: (e as Error | undefined)?.message ?? e,
                }),
            );
        }
    };

    /** 导出诊断包：当前摘要 + 内存明细 + 上次运行失败，给开发者排查 */
    const onDiagExport = async () => {
        try {
            // 一份包要能回答全部问题：现在什么状态、上次跑到哪一步、崩在哪、有多慢
            const perf = perfBaseline();
            const crashes = errorLog.getRecords();
            const report =
                diagnostics.formatReport({
                    version: appVersion,
                    platform: os,
                }) +
                '\n\n--- perf baseline ---\n' +
                JSON.stringify(perf, null, 2) +
                '\n\n--- persisted failures (last run) ---\n' +
                JSON.stringify(diagnostics.getPersistedFailures(), null, 2) +
                '\n\n--- archived spans (last run) ---\n' +
                JSON.stringify(
                    diagnostics.getArchivedSpans().slice(-80),
                    null,
                    2,
                ) +
                '\n\n--- crash records (stack) ---\n' +
                (crashes.length
                    ? crashes
                          .map(
                              r =>
                                  `### ${r.source} ${r.name}: ${
                                      r.message
                                  }\nroute=${String(
                                      r.route,
                                  )}\nplugins=${r.plugins.join(',')}\n${
                                      r.stack
                                  }\n`,
                          )
                          .join('\n')
                    : 'none');
            if (!(await Sharing.isAvailableAsync())) {
                await Clipboard.setStringAsync(report);
                Toast.success(t('diag.exported'));
                return;
            }
            const path = `${CachesDirectoryPath}/freetune-diag-${Date.now()}.txt`;
            await writeFile(path, report, 'utf8');
            await Sharing.shareAsync(`file://${path}`, {
                mimeType: 'text/plain',
                dialogTitle: t('diag.export'),
            });
            Toast.success(t('diag.exported'));
        } catch (e: unknown) {
            Toast.warn(String((e as Error | undefined)?.message || e));
        }
    };

    /** 崩溃包：只带崩溃相关内容，比全量诊断包小得多，发给开发者最省事 */
    const onCrashExport = async () => {
        try {
            const perf = perfBaseline();
            const records = errorLog.getRecords();
            const spans = diagnostics.getArchivedSpans().slice(-40);
            const report =
                `FreeTune crash report\nversion=${appVersion}\nplatform=${os}\n` +
                `boot=${perf.bootMs ?? '-'}ms audio p50=${
                    perf.audioP50 ?? '-'
                }/p95=${perf.audioP95 ?? '-'} (n=${perf.audioSamples})\n` +
                '\n--- crashes ---\n' +
                (records.length
                    ? records
                          .map(
                              r =>
                                  `### ${r.source} ${r.name}: ${r.message}\n` +
                                  `route=${String(
                                      r.route,
                                  )} plugins=${r.plugins.join(',')}\n` +
                                  (r.spans?.length
                                      ? `spans=\n${r.spans.join('\n')}\n`
                                      : '') +
                                  `${r.stack}\n`,
                          )
                          .join('\n')
                    : 'none') +
                '\n--- spans before failure ---\n' +
                (spans.length ? JSON.stringify(spans, null, 2) : 'none') +
                '\n\n(本报告仅在本机生成，App 不会自动上传任何内容)\n';
            if (!(await Sharing.isAvailableAsync())) {
                await Clipboard.setStringAsync(report);
            } else {
                const path = `${CachesDirectoryPath}/freetune-crash-${Date.now()}.txt`;
                await writeFile(path, report, 'utf8');
                await Sharing.shareAsync(`file://${path}`, {
                    mimeType: 'text/plain',
                    dialogTitle: t('crash.export'),
                });
            }
            Toast.success(t('crash.exported'));
        } catch (e: unknown) {
            Toast.warn(String((e as Error | undefined)?.message || e));
        }
    };

    const onExport = async () => {
        try {
            const report = sessionLog.formatReport({
                version: appVersion,
                platform: os,
            });
            if (!(await Sharing.isAvailableAsync())) {
                await Clipboard.setStringAsync(report);
                Toast.success(t('sessionLog.copied'));
                return;
            }
            const path = `${CachesDirectoryPath}/freetune-session-${Date.now()}.txt`;
            await writeFile(path, report, 'utf8');
            await Sharing.shareAsync(`file://${path}`, {
                mimeType: 'text/plain',
                dialogTitle: t('sessionLog.export'),
            });
            Toast.success(t('sessionLog.exported'));
        } catch (e: unknown) {
            Toast.warn(
                t('sessionLog.exportFailed', {
                    reason: (e as Error | undefined)?.message ?? e,
                }),
            );
        }
    };

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar
                menu={[
                    {
                        icon: 'document-outline',
                        title: t('sessionLog.copy'),
                        onPress: onCopy,
                    },
                    {
                        icon: 'arrow-down-tray',
                        title: t('sessionLog.export'),
                        onPress: onExport,
                    },
                    {
                        icon: 'circle-stack',
                        title: t('diag.copy'),
                        onPress: async () => {
                            await Clipboard.setStringAsync(
                                diagnostics.formatReport({
                                    version: appVersion,
                                    platform: os,
                                }),
                            );
                            Toast.success(t('diag.copied'));
                        },
                    },
                    {
                        icon: 'arrow-up-tray',
                        title: t('diag.export'),
                        onPress: onDiagExport,
                    },
                    {
                        icon: 'trash-outline',
                        title: t('sessionLog.clear'),
                        onPress: () => sessionLog.clear(),
                    },
                ]}
            >
                {t('errorLog.title')}
            </AppBar>
            <View style={styles.wrapper}>
                {/* 性能基线：先有数字再谈优化，否则改哪儿都是凭感觉 */}
                {(() => {
                    const perf = perfBaseline();
                    if (perf.bootMs === null && perf.audioSamples === 0) {
                        return null;
                    }
                    return (
                        <View
                            style={[
                                styles.diagCard,
                                { borderColor: palette.divider },
                            ]}
                        >
                            <View style={styles.diagHead}>
                                <ThemeText fontWeight="bold">
                                    {t('perf.title')}
                                </ThemeText>
                            </View>
                            {perf.bootMs !== null ? (
                                <ThemeText
                                    fontSize="description"
                                    style={[
                                        styles.diagLine,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {`${t('perf.boot')}: ${perf.bootMs}ms`}
                                </ThemeText>
                            ) : null}
                            {perf.assembleMs !== null ||
                            perf.syncBootMs !== null ? (
                                <ThemeText
                                    fontSize="description"
                                    style={[
                                        styles.diagLine,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {`${t('perf.stage')}: 装配 ${
                                        perf.assembleMs ?? '-'
                                    }ms · 同步启动 ${perf.syncBootMs ?? '-'}ms`}
                                </ThemeText>
                            ) : null}
                            {perf.sheetMs !== null ? (
                                <ThemeText
                                    fontSize="description"
                                    style={[
                                        styles.diagLine,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {`${t('perf.sheet')}: ${perf.sheetMs}ms`}
                                </ThemeText>
                            ) : null}
                            {perf.audioSamples ? (
                                <ThemeText
                                    fontSize="description"
                                    style={[
                                        styles.diagLine,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {`${t('perf.audio', {
                                        n: perf.audioSamples,
                                        p50: perf.audioP50 ?? 0,
                                        p95: perf.audioP95 ?? 0,
                                    })}`}
                                </ThemeText>
                            ) : null}
                        </View>
                    );
                })()}

                {/* 上次运行的链路：失败列表只说明「哪些失败」，这里能还原「当时走到第几级」 */}
                {(() => {
                    const days = diagnostics.getArchivedSpanDays();
                    const archived = diagnostics.getArchivedSpansForDay(
                        spanDay ?? undefined,
                    );
                    if (!archived.length) {
                        return null;
                    }
                    // 按 trace 分组，只展示最近的两次动作，避免长列表
                    const traces = new Map<string, typeof archived>();
                    archived.forEach(span => {
                        const list = traces.get(span.traceId) ?? [];
                        list.push(span);
                        traces.set(span.traceId, list);
                    });
                    const latest = [...traces.entries()].slice(-2).reverse();
                    return (
                        <View
                            style={[
                                styles.diagCard,
                                { borderColor: palette.divider },
                            ]}
                        >
                            <View style={styles.diagHead}>
                                <Pressable
                                    hitSlop={8}
                                    accessibilityRole="button"
                                    disabled={days.length < 2}
                                    onPress={() => {
                                        showDialog('RadioDialog', {
                                            title: t('diag.chain'),
                                            content: days.map(d => ({
                                                label:
                                                    d === 'legacy'
                                                        ? '历史（旧格式）'
                                                        : d,
                                                value: d,
                                            })),
                                            defaultSelected: spanDay ?? days[0],
                                            onOk(value: unknown) {
                                                setSpanDay(String(value));
                                            },
                                        });
                                    }}
                                >
                                    <ThemeText fontWeight="bold">
                                        {`${t('diag.chain')} · ${
                                            spanDay ?? days[0] ?? ''
                                        }`}
                                    </ThemeText>
                                </Pressable>
                                {days.length > 1 ? (
                                    <ThemeText
                                        fontSize="description"
                                        style={{ color: palette.textTertiary }}
                                    >
                                        {t('diag.chainSwitch')}
                                    </ThemeText>
                                ) : null}
                            </View>
                            {latest.map(([traceId, spans]) => (
                                <View key={traceId} style={styles.diagRecent}>
                                    {spans.map(span => (
                                        <ThemeText
                                            key={span.id}
                                            fontSize="description"
                                            style={[
                                                styles.diagLine,
                                                {
                                                    color:
                                                        span.status === 'fail'
                                                            ? palette.warn
                                                            : palette.textSecondary,
                                                },
                                            ]}
                                        >
                                            {`${formatTime(span.at)} ${
                                                span.stage
                                            } ${
                                                span.status === 'ok' ? '✓' : '✗'
                                            } ${span.durationMs}ms`}
                                        </ThemeText>
                                    ))}
                                </View>
                            ))}
                        </View>
                    );
                })()}

                <View
                    style={[styles.diagCard, { borderColor: palette.divider }]}
                >
                    <View style={styles.diagHead}>
                        <ThemeText fontWeight="bold">
                            {t('diag.title')}
                        </ThemeText>
                        <ThemeText
                            style={[
                                styles.diagTotal,
                                { color: palette.textSecondary },
                            ]}
                        >
                            {t('diag.total', {
                                n: diag.total,
                                f: diag.failures,
                            })}
                        </ThemeText>
                    </View>
                    {(() => {
                        const past = diagnostics.getPersistedFailures();
                        return past.length ? (
                            <ThemeText
                                style={[
                                    styles.diagLine,
                                    { color: palette.textSecondary },
                                ]}
                            >
                                {`${t('diag.lastRun')}: ${past.length}`}
                            </ThemeText>
                        ) : null;
                    })()}
                    <View style={styles.diagChips}>
                        {(
                            [
                                ['network', diag.byOwner.network, palette.warn],
                                ['source', diag.byOwner.source, palette.accent],
                                ['plugin', diag.byOwner.plugin, palette.text],
                                [
                                    'app',
                                    diag.byOwner.app,
                                    palette.textSecondary,
                                ],
                            ] as const
                        ).map(([owner, count, color]) => (
                            <View
                                key={owner}
                                style={[
                                    styles.diagChip,
                                    { backgroundColor: palette.accentSoft },
                                ]}
                            >
                                <ThemeText
                                    fontSize="description"
                                    style={{ color }}
                                >
                                    {`${ownerLabel(owner)} ${count}`}
                                </ThemeText>
                            </View>
                        ))}
                    </View>
                    {diag.byPlugin.length ? (
                        <ThemeText
                            fontSize="description"
                            style={[
                                styles.diagLine,
                                { color: palette.textSecondary },
                            ]}
                        >
                            {t('diag.pluginFail', {
                                list: diag.byPlugin
                                    .map(p => `${p.plugin}×${p.count}`)
                                    .join('、'),
                            })}
                        </ThemeText>
                    ) : null}
                    {diag.byVendor.length ? (
                        <ThemeText
                            fontSize="description"
                            style={[
                                styles.diagLine,
                                { color: palette.textSecondary },
                            ]}
                        >
                            {t('diag.health', {
                                list: diag.byVendor
                                    .map(
                                        v =>
                                            `${v.vendor} ${v.success}/${
                                                v.success + v.fail
                                            } · ${v.p95}ms`,
                                    )
                                    .join('；'),
                            })}
                        </ThemeText>
                    ) : null}
                    {diag.recent.length ? (
                        <View style={styles.diagRecent}>
                            <ThemeText fontSize="description" fontWeight="bold">
                                {t('diag.recent')}
                            </ThemeText>
                            {diag.recent.slice(0, 5).map(span => (
                                <ThemeText
                                    key={span.id}
                                    fontSize="description"
                                    style={[
                                        styles.diagLine,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {`[${span.layer}/${ownerLabel(
                                        span.owner,
                                    )}] ${span.stage} ${
                                        span.errorCode ?? ''
                                    } · ${span.durationMs}ms${
                                        span.detail ? ` · ${span.detail}` : ''
                                    }${span.why ? `\n原因：${span.why}` : ''}${
                                        span.fix ? `\n修法：${span.fix}` : ''
                                    }`}
                                </ThemeText>
                            ))}
                        </View>
                    ) : null}
                </View>

                {/* 崩溃记录：崩溃栈不进自动上报，用户自己决定给谁看 */}
                <View
                    style={[styles.diagCard, { borderColor: palette.divider }]}
                >
                    <View style={styles.diagHead}>
                        <ThemeText fontWeight="bold">
                            {t('crash.title')}
                        </ThemeText>
                        <ThemeText
                            style={[
                                styles.diagTotal,
                                { color: palette.textSecondary },
                            ]}
                        >
                            {t('crash.count', {
                                n: errorLog.getRecords().length,
                            })}
                        </ThemeText>
                    </View>
                    {(() => {
                        const latest = errorLog.getRecords()[0];
                        return latest ? (
                            <ThemeText
                                fontSize="description"
                                style={[
                                    styles.diagLine,
                                    { color: palette.warn },
                                ]}
                                numberOfLines={2}
                            >
                                {`${latest.name}: ${latest.message}`}
                            </ThemeText>
                        ) : (
                            <ThemeText
                                fontSize="description"
                                style={[
                                    styles.diagLine,
                                    { color: palette.textSecondary },
                                ]}
                            >
                                {t('crash.none')}
                            </ThemeText>
                        );
                    })()}
                    <ThemeText
                        fontSize="description"
                        style={[
                            styles.diagLine,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {t('crash.reportOff')}
                    </ThemeText>
                    <View style={styles.diagChips}>
                        <Pressable
                            hitSlop={8}
                            accessibilityRole="button"
                            onPress={onCrashExport}
                            style={[
                                styles.diagChip,
                                { backgroundColor: palette.accentSoft },
                            ]}
                        >
                            <ThemeText
                                fontSize="description"
                                style={{ color: palette.accent }}
                            >
                                {t('crash.export')}
                            </ThemeText>
                        </Pressable>
                    </View>
                </View>

                <View
                    style={[styles.diagCard, { borderColor: palette.divider }]}
                >
                    <View style={styles.diagHead}>
                        <ThemeText fontWeight="bold">
                            {t('diag.probe')}
                        </ThemeText>
                        <Pressable
                            hitSlop={8}
                            accessibilityRole="button"
                            disabled={probing}
                            onPress={onProbe}
                            style={({ pressed }) => [
                                styles.probeButton,
                                {
                                    backgroundColor: palette.accent,
                                    opacity: pressed || probing ? 0.6 : 1,
                                },
                            ]}
                        >
                            <ThemeText
                                fontSize="description"
                                style={{ color: palette.onAccent }}
                            >
                                {probing
                                    ? t('diag.probeRunning')
                                    : t('diag.probeRun')}
                            </ThemeText>
                        </Pressable>
                    </View>
                    {probe ? (
                        <View style={styles.diagRecent}>
                            {probe.steps.map(item => (
                                <ThemeText
                                    key={item.key}
                                    fontSize="description"
                                    style={[
                                        styles.diagLine,
                                        {
                                            color:
                                                item.status === 'ok'
                                                    ? palette.textSecondary
                                                    : palette.accent,
                                        },
                                    ]}
                                >
                                    {`${item.status === 'ok' ? '✓' : '✕'} ${
                                        item.label
                                    } · ${item.ms}ms${
                                        item.reason ? ` · ${item.reason}` : ''
                                    }`}
                                </ThemeText>
                            ))}
                            {probe.vendors.map(vendor => (
                                <ThemeText
                                    key={vendor.id}
                                    fontSize="description"
                                    style={[
                                        styles.diagLine,
                                        {
                                            color: vendor.steps.every(
                                                x => x.status === 'ok',
                                            )
                                                ? palette.textSecondary
                                                : palette.accent,
                                        },
                                    ]}
                                >
                                    {`${vendor.name}: ${vendor.steps
                                        .map(
                                            x =>
                                                `${
                                                    x.status === 'ok'
                                                        ? '✓'
                                                        : '✕'
                                                }${x.label} ${x.ms}ms${
                                                    x.reason
                                                        ? `(${x.reason})`
                                                        : ''
                                                }`,
                                        )
                                        .join('  ')}`}
                                </ThemeText>
                            ))}
                        </View>
                    ) : (
                        <ThemeText
                            fontSize="description"
                            style={[
                                styles.diagLine,
                                { color: palette.textSecondary },
                            ]}
                        >
                            {t('diag.probeNone')}
                        </ThemeText>
                    )}
                </View>

                <FlashList
                    data={entries}
                    keyExtractor={entry => `${entry.id}`}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => (
                        <EntryRow entry={item} label={label} />
                    )}
                    ListEmptyComponent={
                        <View style={styles.emptyBox}>
                            <Icon
                                name="check-circle-outline"
                                size={rpx(56)}
                                color={palette.textTertiary}
                            />
                            <ThemeText
                                style={[
                                    styles.emptyText,
                                    { color: palette.textSecondary },
                                ]}
                            >
                                {t('sessionLog.empty')}
                            </ThemeText>
                        </View>
                    }
                />
            </View>
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            flex: 1,
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        diagCard: {
            marginHorizontal: rpx(24),
            marginTop: rpx(8),
            padding: rpx(16),
            borderWidth: StyleSheet.hairlineWidth,
            borderRadius: rpx(16),
        },
        diagHead: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        diagTotal: {
            fontSize: rpx(22),
        },
        diagChips: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: rpx(8),
            marginTop: rpx(10),
        },
        diagChip: {
            paddingHorizontal: rpx(12),
            paddingVertical: rpx(4),
            borderRadius: rpx(999),
        },
        probeButton: {
            paddingHorizontal: rpx(16),
            paddingVertical: rpx(8),
            borderRadius: rpx(999),
        },
        diagLine: {
            fontSize: rpx(20),
            lineHeight: rpx(28),
            marginTop: rpx(8),
        },
        diagRecent: {
            marginTop: rpx(6),
        },
        listContent: {
            paddingHorizontal: rpx(24),
            paddingBottom: rpx(24),
        },
        row: {
            borderBottomWidth: StyleSheet.hairlineWidth,
            paddingVertical: rpx(14),
        },
        rowHead: {
            flexDirection: 'row',
            alignItems: 'center',
        },
        tag: {
            fontSize: rpx(20),
        },
        message: {
            fontSize: rpx(24),
            lineHeight: rpx(34),
            marginTop: rpx(4),
        },
        emptyBox: {
            alignItems: 'center',
            paddingTop: rpx(140),
        },
        emptyText: {
            marginTop: rpx(16),
            fontSize: rpx(26),
        },
    }),
);
