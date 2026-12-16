import Text from "@ft/base/appText";
import { useCurrentLyricItem, useLyricState } from "@ft/core/lyricManager";
import { useI18N } from "@ft/i18n";
import usePlayerForeground from "@ft/pages/musicDetail/hooks/usePlayerForeground";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useCurrentMusic } from "@/compat/trackPlayer";

interface IProps {
    /** 点整块跳完整歌词页 */
    onPress?: () => void;
}

/**
 * 封面下方的歌词预览 + 歌曲信息
 *
 * 显示当前句前后共 7 行歌词（当前句高亮，其余弱化），往下多展示两行，
 * 行距舒展、垂直居中不拥挤。点这块进入完整歌词页。无歌词时给友好提示。
 * 全部使用暖阳前景 token，与主题一致。
 */
export default function SongInfo({ onPress }: IProps) {
    const { t } = useI18N();
    const fg = usePlayerForeground();
    const musicItem = useCurrentMusic();
    const current = useCurrentLyricItem();
    const { lyrics } = useLyricState();

    const idx = current?.index ?? -1;
    // 当前句前 4 行 + 当前句 + 后 7 行 = 共 12 行；把歌词与进度条之间的大留白换成实际歌词
    // 播放头落在第一句歌词之前（前奏）时 idx 是 -1：这时仍要从第 1 行开始铺满预览，
    // 否则歌词已经加载好却因为没有「当前句」直接显示“暂无歌词”。
    const start = idx >= 0 ? Math.max(0, idx - 4) : 0;
    const lines: { key: number; text: string; active: boolean }[] = [];
    if (lyrics?.length) {
        for (let i = start; i < Math.min(start + 12, lyrics.length); i++) {
            lines.push({
                key: i,
                text: lyrics[i]?.lrc ?? "",
                active: i === idx,
            });
        }
    }

    return (
        <Pressable hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("musicDetail.viewLyric")}
            onPress={onPress}
            style={({ pressed }) => [
                styles.wrapper,
                { opacity: pressed ? 0.7 : 1 },
            ]}>
            <View style={styles.lyricBox}>
                {lines.length ? (
                    lines.map(line => (
                        <Text
                            key={line.key}
                            numberOfLines={1}
                            style={[
                                styles.lyricLine,
                                line.active
                                    ? styles.currentLyric
                                    : styles.otherLyric,
                                {
                                    color: line.active
                                        ? fg.primary
                                        : fg.dim,
                                },
                            ]}>
                            {line.text}
                        </Text>
                    ))
                ) : (
                    <Text
                        style={[styles.currentLyric, { color: fg.secondary }]}>
                        {t("musicDetail.noLyricHint")}
                    </Text>
                )}
            </View>
            <Text
                numberOfLines={1}
                style={[styles.subtitle, { color: fg.secondary }]}>
                {musicItem?.album
                    ? `${musicItem.artist ?? ""} · ${musicItem.album}`
                    : musicItem?.artist ?? ""}
            </Text>
        </Pressable>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        alignItems: "center",
        paddingHorizontal: rpx(48),
        paddingTop: rpx(4),
    },
    lyricBox: {
        alignItems: "center",
        justifyContent: "center",
    },
    lyricLine: {
        textAlign: "center",
        includeFontPadding: false,
    },
    currentLyric: {
        fontSize: rpx(34),
        fontWeight: "700",
    },
    otherLyric: {
        fontSize: rpx(26),
        marginTop: rpx(18),
    },
    subtitle: {
        fontSize: rpx(23),
        marginTop: rpx(18),
        textAlign: "center",
        includeFontPadding: false,
    },
    }),
);
