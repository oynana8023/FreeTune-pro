/**
 * 海报歌词选择页（二级页面）
 *
 * 独立静态页：整首歌词一次列全，**不跟随播放滚动、不做高亮动画**，
 * 滚动完全由手指控制。勾选上限 8 句，确认后写回海报草稿。
 */
import Icon from "@ft/base/icon";
import ThemeText from "@ft/base/themeText";
import { useLyricState } from "@ft/core/lyricManager";
import { writePosterDraft, songKeyOf } from "@ft/core/posterDraft";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import { useNavigation } from "@react-navigation/native";
import React, { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

const MAX_LINES = 8;

export default function PosterLyricPicker() {
    const { musicItem, selected = [], lyrics } = useParams<"poster-lyric">();
    const navigation = useNavigation<any>();
    const { t } = useI18N();
    const palette = useConceptPalette();
    const state = useLyricState();

    /** 优先用调用方带过来的整首歌词（歌词编辑页），否则用 core 的当前歌词 */
    const allLines = useMemo(() => {
        const fromProps = (lyrics ?? []).map(line => line.trim()).filter(Boolean);
        if (fromProps.length) return fromProps;
        return state.lyrics.map(item => item.lrc.trim()).filter(Boolean);
    }, [lyrics, state.lyrics]);

    const [picked, setPicked] = useState<string[]>(selected.filter(Boolean));

    const toggle = (line: string) => {
        setPicked(prev => {
            if (prev.includes(line)) {
                return prev.filter(item => item !== line);
            }
            if (prev.length >= MAX_LINES) {
                Toast.warn(t("posterLyric.max", { count: String(MAX_LINES) }));
                return prev;
            }
            return [...prev, line];
        });
    };

    const confirm = () => {
        writePosterDraft(songKeyOf(musicItem), { lyrics: picked });
        navigation.goBack();
    };

    return (
        <View style={styles.root}>
            <View style={styles.header}>
                <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Icon name="arrow-left" size={rpx(36)} color={palette.text} />
                </Pressable>
                <ThemeText fontSize="title" fontWeight="bold">
                    {t("posterLyric.title")}
                </ThemeText>
                <Pressable onPress={confirm} style={styles.confirmBtn}>
                    <ThemeText style={{ color: palette.accent }}>
                        {t("posterLyric.confirm")}
                    </ThemeText>
                </Pressable>
            </View>

            <View style={styles.tipRow}>
                <ThemeText style={{ color: palette.textTertiary, fontSize: rpx(20) }}>
                    {t("posterLyric.selected", {
                        count: String(picked.length),
                        max: String(MAX_LINES),
                    })}
                </ThemeText>
            </View>

            {allLines.length ? (
                <ScrollView
                    style={styles.list}
                    contentContainerStyle={styles.listContent}>
                    {allLines.map((line, index) => {
                        const active = picked.includes(line);
                        return (
                            <Pressable
                                key={`${index}-${line}`}
                                onPress={() => toggle(line)}
                                style={[
                                    styles.row,
                                    {
                                        borderBottomColor: palette.divider,
                                        backgroundColor: active
                                            ? `${palette.accent}14`
                                            : "transparent",
                                    },
                                ]}>
                                <ThemeText
                                    numberOfLines={2}
                                    style={{
                                        flex: 1,
                                        fontSize: rpx(24),
                                        color: active ? palette.accent : palette.text,
                                    }}>
                                    {line}
                                </ThemeText>
                                <View
                                    style={[
                                        styles.check,
                                        {
                                            borderColor: active
                                                ? palette.accent
                                                : palette.textTertiary,
                                            backgroundColor: active
                                                ? palette.accent
                                                : "transparent",
                                        },
                                    ]}>
                                    {active ? (
                                        <Icon
                                            name="check"
                                            size={rpx(22)}
                                            color="#FFFFFF"
                                        />
                                    ) : null}
                                </View>
                            </Pressable>
                        );
                    })}
                </ScrollView>
            ) : (
                <View style={styles.empty}>
                    <ThemeText style={{ color: palette.textTertiary }}>
                        {t("posterLyric.empty")}
                    </ThemeText>
                </View>
            )}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        root: { flex: 1 },
        header: {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: rpx(20),
            paddingTop: rpx(16),
            paddingBottom: rpx(12),
        },
        backBtn: { width: rpx(64), height: rpx(64), justifyContent: "center" },
        confirmBtn: { paddingHorizontal: rpx(16), paddingVertical: rpx(8) },
        tipRow: { paddingHorizontal: rpx(24), paddingBottom: rpx(8) },
        list: { flex: 1 },
        listContent: { paddingBottom: rpx(48) },
        row: {
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: rpx(24),
            paddingVertical: rpx(16),
            borderBottomWidth: StyleSheet.hairlineWidth,
        },
        check: {
            width: rpx(32),
            height: rpx(32),
            borderRadius: rpx(16),
            borderWidth: 1,
            marginLeft: rpx(16),
            alignItems: "center",
            justifyContent: "center",
        },
        empty: { flex: 1, alignItems: "center", justifyContent: "center" },
    }),
);
