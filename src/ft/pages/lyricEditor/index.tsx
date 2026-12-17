/**
 * 歌词编辑页
 *
 * 引擎 `core/lyric` 已提供 `getEffectiveLyric`（取这首歌实际在用的词与来源）与
 * `setCustomLyric`（落自定义词，覆盖任何来源）。本页只做「看得见的编辑器」：
 * 原文 / 译文两个 Tab，保存写回自定义词，恢复默认回落插件词。
 *
 * 为什么不做时间轴打点：我们的关联歌词（`associateLrc`）已经能从别的歌拿带轴词，
 * 偏移也能单独调（`setLyricOffset`）；手写时间轴是低频重活，先留纯文本编辑，
 * 用户最常见的诉求（改错字、补译名、贴一份整词）都能满足。
 */
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate, useParams } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Pressable,
    ScrollView,
    StyleSheet,
    TextInput,
    View,
} from 'react-native';

import { useCurrentMusic, useProgress } from '@/compat/trackPlayer';
import { lyric, parseLyric } from '@/core/lyric';
import { player } from '@/core/player';

type EditorTab = 'original' | 'translation' | 'timeline';

/** 秒 → [mm:ss.xx]（LRC 时间标签；分超过 60 仍按分钟累加，播放器都能吃） */
function toLrcTime(sec: number): string {
    const s = Math.max(0, sec);
    const mm = Math.floor(s / 60);
    const ss = Math.floor(s % 60);
    const cs = Math.round((s - Math.floor(s)) * 100);
    // 进位：99.6 会被 round 成 100
    const csFixed = cs === 100 ? 99 : cs;
    return `[${String(mm).padStart(2, '0')}:${String(ss).padStart(
        2,
        '0',
    )}.${String(csFixed).padStart(2, '0')}]`;
}

/** 行时间改动后回写整份 LRC：保留原顺序，只替换时间标签 */
function rebuildLrc(lines: { time: number; text: string }[]): string {
    return lines.map(line => `${toLrcTime(line.time)}${line.text}`).join('\n');
}

export default function LyricEditorPage() {
    const navigate = useNavigate();
    const { t } = useI18N();
    const palette = useConceptPalette();
    const params = useParams<'lyric-editor'>();
    const currentMusic = useCurrentMusic();

    /** 路由参数优先，否则编当前播放的这首 */
    const musicItem = params?.musicItem ?? currentMusic;

    const [tab, setTab] = useState<EditorTab>('original');
    const [original, setOriginal] = useState('');
    const [translation, setTranslation] = useState('');
    const [origin, setOrigin] = useState<string>('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    /** 时间轴 Tab 的本地编辑副本：改时间只改这里，保存时统一回写成 original */
    const [timelineLines, setTimelineLines] = useState<
        { time: number; text: string }[]
    >([]);
    const progress = useProgress();

    useEffect(() => {
        let alive = true;
        if (!musicItem) {
            setLoading(false);
            return;
        }
        setLoading(true);
        lyric
            .getEffectiveLyric(musicItem)
            .then(effective => {
                if (!alive) {
                    return;
                }
                setOriginal(effective.text?.rawLrc ?? '');
                setTranslation(effective.text?.translation ?? '');
                switch (effective.origin.kind) {
                    case 'custom':
                        setOrigin(t('lyricEditor.originCustom'));
                        break;
                    case 'associated':
                        setOrigin(t('lyricEditor.originAssociated'));
                        break;
                    default:
                        setOrigin(t('lyricEditor.originPlugin'));
                }
            })
            .catch(() => {
                if (alive) {
                    setOriginal('');
                    setTranslation('');
                }
            })
            .finally(() => {
                if (alive) {
                    setLoading(false);
                }
            });
        return () => {
            alive = false;
        };
        // 只随歌曲身份变化重载，不随 tab / 输入变化
    }, [musicItem, t]);

    // 时间轴只在进入该 Tab 时从原文解析一次，避免边打字边重排导致光标/滚动丢失
    const openTimeline = () => {
        const parsed = parseLyric(original);
        setTimelineLines(
            parsed.lines.map(line => ({ time: line.time, text: line.text })),
        );
        setTab('timeline');
    };

    const shiftLineToPosition = (index: number) => {
        const position = progress?.position ?? 0;
        setTimelineLines(prev => {
            const next = [...prev];
            const target = next[index];
            if (!target) {
                return prev;
            }
            next[index] = { ...target, time: position };
            // 排序保持与时间一致（改早改晚都立即反映到顺序与后续保存）
            return next.sort((a, b) => a.time - b.time);
        });
    };

    const removeLine = (index: number) => {
        setTimelineLines(prev => prev.filter((_, i) => i !== index));
    };

    const hint = useMemo(() => {
        const lines = original ? original.split('\n').length : 0;
        return t('lyricEditor.lineCount', { count: lines });
    }, [original, t]);

    const onSave = async () => {
        if (!musicItem || saving) {
            return;
        }
        setSaving(true);
        try {
            const lrcToSave = timelineLines.length
                ? rebuildLrc(timelineLines)
                : original;
            await lyric.setCustomLyric(
                musicItem,
                lrcToSave.trim()
                    ? {
                          rawLrc: lrcToSave,
                          translation: translation.trim()
                              ? translation
                              : undefined,
                      }
                    : null,
            );
            if (timelineLines.length) {
                setOriginal(lrcToSave);
            }
            Toast.success(t('lyricEditor.saved'));
            setOrigin(t('lyricEditor.originCustom'));
        } catch (e: unknown) {
            Toast.warn(
                t('lyricEditor.saveFailed', {
                    reason: (e as Error | undefined)?.message ?? e,
                }),
            );
        } finally {
            setSaving(false);
        }
    };

    const onReset = () => {
        if (!musicItem) {
            return;
        }
        showDialog('SimpleDialog', {
            title: t('lyricEditor.reset'),
            content: t('lyricEditor.resetConfirm'),
            onOk: async () => {
                try {
                    await lyric.resetLyric(musicItem);
                    // 回读一遍：恢复默认后的实际用词可能来自插件，直接空着会让人以为词没了
                    const effective = await lyric.getEffectiveLyric(musicItem);
                    setOriginal(effective.text?.rawLrc ?? '');
                    setTranslation(effective.text?.translation ?? '');
                    setOrigin(
                        effective.origin.kind === 'custom'
                            ? t('lyricEditor.originCustom')
                            : effective.origin.kind === 'associated'
                            ? t('lyricEditor.originAssociated')
                            : t('lyricEditor.originPlugin'),
                    );
                    Toast.success(t('lyricEditor.resetDone'));
                } catch (e: unknown) {
                    Toast.warn(
                        t('lyricEditor.saveFailed', {
                            reason: (e as Error | undefined)?.message ?? e,
                        }),
                    );
                }
            },
        });
    };

    const tabStyle = (active: boolean) => [
        styles.tab,
        {
            backgroundColor: active ? palette.accentSoft : 'transparent',
            borderColor: active ? palette.accent : palette.divider,
        },
    ];

    const inputStyle = [
        styles.input,
        {
            color: palette.text,
            backgroundColor: palette.surfaceMuted,
            borderColor: palette.divider,
        },
    ];

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar
                menu={[
                    {
                        icon: 'album-outline',
                        title: t('lyricEditor.poster'),
                        onPress: () => {
                            const lines = (
                                timelineLines.length
                                    ? timelineLines.map(line => line.text)
                                    : original.split('\n')
                            )
                                .map(line =>
                                    line.replace(/^\[[^\]]+\]/, '').trim(),
                                )
                                .filter(Boolean);
                            navigate(ROUTE_PATH.POSTER_EDITOR, {
                                musicItem: musicItem ?? undefined,
                                lyricLines: lines,
                            });
                        },
                    },
                    {
                        icon: 'arrow-path',
                        title: t('lyricEditor.reset'),
                        onPress: onReset,
                    },
                ]}
                actions={[
                    {
                        icon: 'check',
                        accessibilityLabel: t('lyricEditor.save'),
                        onPress: onSave,
                    },
                ]}
            >
                {t('lyricEditor.title')}
            </AppBar>

            {/* edge-to-edge 下 adjustResize 失效，输入区自己让出键盘高度，
                否则多行歌词编辑器整块被键盘压住 */}
            <KeyboardAvoidingView
                behavior="padding"
                style={globalStyle.fwflex1}
            >
                <View style={styles.wrapper}>
                    <View style={styles.titleRow}>
                        <ThemeText
                            numberOfLines={1}
                            style={[styles.songTitle, { color: palette.text }]}
                        >
                            {musicItem
                                ? `${musicItem.title}${
                                      musicItem.artist
                                          ? ` · ${musicItem.artist}`
                                          : ''
                                  }`
                                : t('lyricEditor.noSong')}
                        </ThemeText>
                    </View>

                    <View style={styles.tabRow}>
                        <Pressable
                            hitSlop={8}
                            onPress={() => setTab('original')}
                            style={tabStyle(tab === 'original')}
                        >
                            <ThemeText
                                style={[
                                    styles.tabText,
                                    {
                                        color:
                                            tab === 'original'
                                                ? palette.accent
                                                : palette.textSecondary,
                                    },
                                ]}
                            >
                                {t('lyricEditor.tabOriginal')}
                            </ThemeText>
                        </Pressable>
                        <Pressable
                            hitSlop={8}
                            onPress={() => setTab('translation')}
                            style={tabStyle(tab === 'translation')}
                        >
                            <ThemeText
                                style={[
                                    styles.tabText,
                                    {
                                        color:
                                            tab === 'translation'
                                                ? palette.accent
                                                : palette.textSecondary,
                                    },
                                ]}
                            >
                                {t('lyricEditor.tabTranslation')}
                            </ThemeText>
                        </Pressable>
                        <Pressable
                            hitSlop={8}
                            onPress={openTimeline}
                            style={tabStyle(tab === 'timeline')}
                        >
                            <ThemeText
                                style={[
                                    styles.tabText,
                                    {
                                        color:
                                            tab === 'timeline'
                                                ? palette.accent
                                                : palette.textSecondary,
                                    },
                                ]}
                            >
                                {t('lyricEditor.tabTimeline')}
                            </ThemeText>
                        </Pressable>
                    </View>

                    {loading ? (
                        <View style={styles.center}>
                            <ActivityIndicator color={palette.accent} />
                        </View>
                    ) : tab === 'timeline' ? (
                        <ScrollView
                            style={styles.timeline}
                            contentContainerStyle={styles.timelineContent}
                        >
                            {timelineLines.length === 0 ? (
                                <ThemeText
                                    style={[
                                        styles.timelineEmpty,
                                        { color: palette.textTertiary },
                                    ]}
                                >
                                    {t('lyricEditor.timelineEmpty')}
                                </ThemeText>
                            ) : (
                                timelineLines.map((line, index) => (
                                    <View
                                        key={`${index}-${line.text}`}
                                        style={[
                                            styles.timelineRow,
                                            { borderColor: palette.divider },
                                        ]}
                                    >
                                        <Pressable
                                            hitSlop={8}
                                            accessibilityRole="button"
                                            accessibilityLabel={t(
                                                'lyricEditor.seekToLine',
                                            )}
                                            onPress={() => {
                                                player.seekTo(line.time);
                                            }}
                                        >
                                            <ThemeText
                                                style={[
                                                    styles.timelineTime,
                                                    { color: palette.accent },
                                                ]}
                                            >
                                                {toLrcTime(line.time).slice(
                                                    1,
                                                    -1,
                                                )}
                                            </ThemeText>
                                        </Pressable>
                                        <ThemeText
                                            numberOfLines={2}
                                            style={[
                                                styles.timelineText,
                                                { color: palette.text },
                                            ]}
                                        >
                                            {line.text ||
                                                t('lyricEditor.blankLine')}
                                        </ThemeText>
                                        <Pressable
                                            hitSlop={8}
                                            accessibilityRole="button"
                                            accessibilityLabel={t(
                                                'lyricEditor.alignToPosition',
                                            )}
                                            onPress={() =>
                                                shiftLineToPosition(index)
                                            }
                                            style={styles.timelineAction}
                                        >
                                            <ThemeText
                                                style={[
                                                    styles.timelineActionText,
                                                    { color: palette.accent },
                                                ]}
                                            >
                                                {t('lyricEditor.align')}
                                            </ThemeText>
                                        </Pressable>
                                        <Pressable
                                            hitSlop={8}
                                            accessibilityRole="button"
                                            accessibilityLabel={t(
                                                'common.delete',
                                            )}
                                            onPress={() => removeLine(index)}
                                            style={styles.timelineAction}
                                        >
                                            <ThemeText
                                                style={[
                                                    styles.timelineActionText,
                                                    {
                                                        color: palette.textTertiary,
                                                    },
                                                ]}
                                            >
                                                {t('lyricEditor.remove')}
                                            </ThemeText>
                                        </Pressable>
                                    </View>
                                ))
                            )}
                        </ScrollView>
                    ) : (
                        <TextInput
                            value={tab === 'original' ? original : translation}
                            onChangeText={
                                tab === 'original'
                                    ? setOriginal
                                    : setTranslation
                            }
                            multiline
                            textAlignVertical="top"
                            placeholder={
                                tab === 'original'
                                    ? t('lyricEditor.placeholderOriginal')
                                    : t('lyricEditor.placeholderTranslation')
                            }
                            placeholderTextColor={palette.textTertiary}
                            style={inputStyle}
                            editable={!!musicItem}
                        />
                    )}

                    <View style={styles.footer}>
                        <ThemeText
                            style={[
                                styles.hint,
                                { color: palette.textTertiary },
                            ]}
                        >
                            {origin ? `${origin} · ${hint}` : hint}
                        </ThemeText>
                        <Pressable
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={t('lyricEditor.save')}
                            onPress={onSave}
                            style={styles.saveButton}
                        >
                            <ThemeText
                                style={[
                                    styles.saveText,
                                    { color: palette.accent },
                                ]}
                            >
                                {saving
                                    ? t('lyricEditor.saving')
                                    : t('lyricEditor.save')}
                            </ThemeText>
                        </Pressable>
                    </View>
                </View>
            </KeyboardAvoidingView>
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
            paddingHorizontal: rpx(24),
        },
        titleRow: {
            paddingVertical: rpx(12),
        },
        songTitle: {
            fontSize: rpx(26),
        },
        tabRow: {
            flexDirection: 'row',
            gap: rpx(12),
            paddingBottom: rpx(12),
        },
        tab: {
            paddingHorizontal: rpx(24),
            height: rpx(56),
            borderRadius: rpx(28),
            borderWidth: StyleSheet.hairlineWidth,
            alignItems: 'center',
            justifyContent: 'center',
        },
        tabText: {
            fontSize: rpx(24),
        },
        input: {
            flex: 1,
            borderRadius: rpx(16),
            borderWidth: StyleSheet.hairlineWidth,
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(16),
            fontSize: rpx(26),
            lineHeight: rpx(40),
            minHeight: rpx(400),
        },
        timeline: {
            flex: 1,
            borderRadius: rpx(16),
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: 'transparent',
        },
        timelineContent: {
            paddingVertical: rpx(8),
        },
        timelineRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: rpx(14),
            paddingHorizontal: rpx(16),
            paddingVertical: rpx(12),
            borderBottomWidth: StyleSheet.hairlineWidth,
        },
        timelineTime: {
            fontSize: rpx(22),
            fontVariant: ['tabular-nums'],
            minWidth: rpx(96),
        },
        timelineText: {
            flex: 1,
            fontSize: rpx(24),
        },
        timelineAction: {
            paddingHorizontal: rpx(6),
            paddingVertical: rpx(4),
        },
        timelineActionText: {
            fontSize: rpx(22),
        },
        timelineEmpty: {
            fontSize: rpx(24),
            paddingVertical: rpx(40),
            textAlign: 'center',
        },
        center: {
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
        },
        footer: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingVertical: rpx(16),
            gap: rpx(16),
        },
        hint: {
            flex: 1,
            fontSize: rpx(22),
        },
        saveButton: {
            paddingHorizontal: rpx(8),
            paddingVertical: rpx(4),
        },
        saveText: {
            fontSize: rpx(26),
            fontWeight: '600',
        },
    }),
);
