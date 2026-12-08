/**
 * 分享海报面板
 *
 * 版式：上方整幅封面（900×700，slice 裁切），中段是自选歌词引文，
 * 底部是曲名 / 歌手 / 品牌签名。歌词不再自动塞满六句小字，而是给出候选句
 * 让用户点选（最多 3 句）——这是用户明确要的「让自己挑歌词放上去」。
 *
 * 出图：react-native-svg 现画 + 自带 toDataURL 原生栅格化 → PNG 落盘。
 * 保存：原生 `saveImageToPictures`（MediaStore.Images，Pictures/FreeTune），
 *       写完相簿立即可见；以前写在私有目录 + 目录已存在时直接跳过拷贝，
 *       才会出现「点了保存但相册里没有」。
 * 分享：expo-sharing 要求 `file://` URI，传裸路径正是
 *       `ExpoSharing.shareAsync has been rejected` 的根因。
 */
import { CachesDirectoryPath, writeFile } from "@dr.pogodin/react-native-fs";
import ListItem from "@ft/base/listItem";
import ThemeText from "@ft/base/themeText";
import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { useCurrentLyricItem, useLyricState } from "@ft/core/lyricManager";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import * as Sharing from "expo-sharing";
import React, { useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from "react-native";
import Svg, {
    ClipPath,
    Defs,
    Image as SvgImage,
    LinearGradient,
    Rect,
    Stop,
    Text as SvgText,
} from "react-native-svg";

import { saveImageToPictures } from "@/infra/sharedStorage";

interface ISharePosterProps {
    musicItem?: IMusic.IMusicItem;
    musicSheet?: IMusic.IMusicSheetItemBase & { musicList?: IMusic.IMusicItem[] };
    /** 从歌词编辑页带过来的词句（可继续在里面挑） */
    lyricLines?: string[];
}

const POSTER_W = 900;
const POSTER_H = 1200;
/** 封面占上半幅，下沿压一条渐隐让歌词区与封面衔接 */
const COVER_H = 700;
/** 歌词区最多 3 句，正好落在封面下 60~280 这段留白 */
const LYRIC_MAX = 3;
const LYRIC_CHARS = 15;

const clampText = (text: string, max: number) =>
    text.length > max ? `${text.slice(0, max)}…` : text;

const artworkUri = (artwork?: string) => artwork || undefined;

export default function SharePoster({
    musicItem,
    musicSheet,
    lyricLines,
}: ISharePosterProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const svgRef = useRef<Svg>(null);
    const [busy, setBusy] = useState(false);

    const lyricState = useLyricState();
    const currentItem = useCurrentLyricItem();

    const uri = artworkUri(
        musicItem?.artwork ??
            (musicSheet?.coverImg as string | undefined) ??
            (musicSheet?.artwork as string | undefined),
    );

    const title = musicItem?.title ?? musicSheet?.title ?? "";
    const artist = musicItem
        ? musicItem.artist ?? ""
        : t("sharePoster.sheetCount", {
              count: String(
                  musicSheet?.musicList?.length ?? musicSheet?.worksNum ?? 0,
              ),
          });
    const album = musicItem?.album ?? (musicItem ? "" : t("sharePoster.sheetType"));

    /** 候选句：优先用调用方给的，否则用当前歌曲歌词，围绕当前播放位置取 14 句 */
    const candidates = useMemo(() => {
        const fromProps = (lyricLines ?? []).map(line => line.trim()).filter(Boolean);
        if (fromProps.length) {
            return fromProps.slice(0, 20);
        }
        const lines = lyricState.lyrics.map(item => item.lrc.trim());
        if (!lines.length) {
            return [];
        }
        const anchor = currentItem?.index ?? 0;
        const start = Math.max(0, Math.min(anchor - 4, lines.length - 14));
        return lines.slice(start, start + 14).filter(Boolean);
    }, [lyricLines, lyricState.lyrics, currentItem?.index]);

    const [selected, setSelected] = useState<string[]>(() => {
        if (lyricLines?.length) {
            return [(lyricLines[0] ?? "").trim()].filter(Boolean);
        }
        return [];
    });

    /** 当前播放的那句默认先选中（有候选、又还没选的时候） */
    const effectiveSelected = useMemo(() => {
        if (selected.length) {
            return selected;
        }
        const current = currentItem?.lrc?.trim();
        return current ? [current] : [];
    }, [selected, currentItem?.lrc]);

    const posterLyric = useMemo(
        () =>
            effectiveSelected
                .map(line => clampText(line, LYRIC_CHARS))
                .slice(0, LYRIC_MAX),
        [effectiveSelected],
    );

    const toggleLine = (line: string) => {
        setSelected(prev => {
            const base = prev.length ? prev : effectiveSelected;
            if (base.includes(line)) {
                return base.filter(item => item !== line);
            }
            if (base.length >= LYRIC_MAX) {
                Toast.warn(t("sharePoster.lyricMax", { count: String(LYRIC_MAX) }));
                return base;
            }
            return [...base, line];
        });
    };

    const displayTitle = useMemo(() => clampText(title, 14), [title]);

    const renderPng = () =>
        new Promise<string>((resolve, reject) => {
            const svg = svgRef.current;
            if (!svg) {
                reject(new Error("poster not ready"));
                return;
            }
            svg.toDataURL(
                async base64 => {
                    if (!base64) {
                        reject(new Error("empty image"));
                        return;
                    }
                    try {
                        const path = `${CachesDirectoryPath}/freetune-poster-${Date.now()}.png`;
                        await writeFile(path, base64, "base64");
                        resolve(path);
                    } catch (e) {
                        reject(e);
                    }
                },
                { width: POSTER_W, height: POSTER_H },
            );
        });

    const withBusy = async (task: (path: string) => Promise<void>) => {
        if (busy) {
            return;
        }
        setBusy(true);
        try {
            const path = await renderPng();
            await task(path);
        } catch (e: any) {
            Toast.warn(
                t("sharePoster.failed", { reason: e?.message ?? String(e) }),
            );
        } finally {
            setBusy(false);
        }
    };

    const onShare = () =>
        withBusy(async path => {
            try {
                if (!(await Sharing.isAvailableAsync())) {
                    Toast.warn(t("sharePoster.shareUnavailable"));
                    return;
                }
                // URI 必须是 file://，裸路径原生侧会判定文件不存在并 reject
                await Sharing.shareAsync(`file://${path}`, {
                    mimeType: "image/png",
                    dialogTitle: t("sharePoster.share"),
                });
            } catch (e: any) {
                Toast.warn(
                    t("sharePoster.failed", { reason: e?.message ?? String(e) }),
                );
            }
        });

    const onSave = () =>
        withBusy(async path => {
            await saveImageToPictures(
                path,
                `FreeTune-${Date.now()}.png`,
                "image/png",
            );
            Toast.success(t("sharePoster.saved"));
        });

    /** 歌词文字的纵向起点：句子多时整体上移，三句也不越过封面下沿 */
    const lyricTop = 760;

    return (
        <PanelBase
            renderBody={() => (
                <>
                    <PanelHeader hideButtons title={t("sharePoster.title")} />
                    <View style={styles.previewWrap}>
                        <Svg
                            ref={svgRef}
                            width={rpx(392)}
                            height={rpx(522)}
                            viewBox={`0 0 ${POSTER_W} ${POSTER_H}`}>
                            <Defs>
                                <LinearGradient
                                    id="posterBg"
                                    x1="0"
                                    y1="0"
                                    x2="0"
                                    y2="1">
                                    <Stop offset="0" stopColor={palette.gradient[0]} />
                                    <Stop offset="1" stopColor={palette.gradient[2] ?? palette.gradient[1]} />
                                </LinearGradient>
                                <LinearGradient
                                    id="coverVeil"
                                    x1="0"
                                    y1="0"
                                    x2="0"
                                    y2="1">
                                    <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                                    <Stop offset="0.7" stopColor="#000000" stopOpacity="0.08" />
                                    <Stop offset="1" stopColor="#000000" stopOpacity="0.5" />
                                </LinearGradient>
                                <ClipPath id="coverClip">
                                    <Rect x="0" y="0" width={POSTER_W} height={COVER_H} />
                                </ClipPath>
                            </Defs>

                            <Rect
                                x="0"
                                y="0"
                                width={POSTER_W}
                                height={POSTER_H}
                                fill="url(#posterBg)"
                            />

                            {/* 整幅封面：无边框、无留白，直接铺满上半幅 */}
                            {uri ? (
                                <>
                                    <SvgImage
                                        x={0}
                                        y={0}
                                        width={POSTER_W}
                                        height={COVER_H}
                                        href={{ uri }}
                                        preserveAspectRatio="xMidYMid slice"
                                        clipPath="url(#coverClip)"
                                    />
                                    <Rect
                                        x="0"
                                        y={COVER_H - 300}
                                        width={POSTER_W}
                                        height={300}
                                        fill="url(#coverVeil)"
                                    />
                                </>
                            ) : null}

                            {/* 歌词引文：左对齐、行距 68，字号随句数收敛 */}
                            {posterLyric.length ? (
                                <>
                                    <Rect
                                        x={56}
                                        y={lyricTop - 34}
                                        width={64}
                                        height={6}
                                        rx={3}
                                        fill={palette.accent}
                                    />
                                    {posterLyric.map((line, index) => (
                                        <SvgText
                                            key={`${index}-${line}`}
                                            x={56}
                                            y={lyricTop + 46 + index * 68}
                                            fill={palette.text}
                                            fontSize={
                                                posterLyric.length > 2 ? 44 : 50
                                            }
                                            fontWeight="bold">
                                            {line}
                                        </SvgText>
                                    ))}
                                </>
                            ) : null}

                            {/* 曲目信息：歌名 / 歌手，压在海报下三分之一 */}
                            <SvgText
                                x={56}
                                y={POSTER_H - 214}
                                fill={palette.text}
                                fontSize={42}
                                fontWeight="bold">
                                {displayTitle}
                            </SvgText>
                            <SvgText
                                x={56}
                                y={POSTER_H - 158}
                                fill={palette.textSecondary}
                                fontSize={30}>
                                {clampText(artist, 22)}
                            </SvgText>
                            {album ? (
                                <SvgText
                                    x={56}
                                    y={POSTER_H - 116}
                                    fill={palette.textTertiary}
                                    fontSize={24}>
                                    {clampText(album, 26)}
                                </SvgText>
                            ) : null}

                            <Rect
                                x={56}
                                y={POSTER_H - 88}
                                width={POSTER_W - 112}
                                height={1}
                                fill={palette.textTertiary}
                                opacity={0.4}
                            />
                            <SvgText
                                x={56}
                                y={POSTER_H - 44}
                                fill={palette.text}
                                fontSize={26}
                                fontWeight="bold">
                                FreeTune
                            </SvgText>
                            <SvgText
                                x={POSTER_W - 56}
                                y={POSTER_H - 44}
                                fill={palette.textTertiary}
                                fontSize={20}
                                textAnchor="end">
                                {t("sharePoster.slogan")}
                            </SvgText>
                        </Svg>
                        {busy ? (
                            <View style={styles.busyMask}>
                                <ActivityIndicator color={palette.accent} />
                            </View>
                        ) : null}
                    </View>

                    {candidates.length ? (
                        <>
                            <ThemeText style={styles.pickTitle}>
                                {t("sharePoster.pickLyric", {
                                    count: String(effectiveSelected.length),
                                    max: String(LYRIC_MAX),
                                })}
                            </ThemeText>
                            <ScrollView style={styles.pickScroll}>
                                <View style={styles.pickWrap}>
                                    {candidates.map((line, index) => {
                                        const active = effectiveSelected.includes(line);
                                        return (
                                            <Pressable
                                                key={`${index}-${line}`}
                                                onPress={() => toggleLine(line)}
                                                style={[
                                                    styles.chip,
                                                    {
                                                        borderColor: active
                                                            ? palette.accent
                                                            : palette.textTertiary,
                                                        backgroundColor: active
                                                            ? `${palette.accent}22`
                                                            : "transparent",
                                                    },
                                                ]}>
                                                <ThemeText
                                                    numberOfLines={1}
                                                    style={styles.chipText}>
                                                    {clampText(line, 22)}
                                                </ThemeText>
                                            </Pressable>
                                        );
                                    })}
                                </View>
                            </ScrollView>
                        </>
                    ) : null}

                    <ListItem withHorizontalPadding onPress={onShare}>
                        <ListItem.ListItemIcon
                            width={rpx(48)}
                            icon="arrow-up-tray"
                        />
                        <ListItem.Content title={t("sharePoster.share")} />
                    </ListItem>
                    <ListItem withHorizontalPadding onPress={onSave}>
                        <ListItem.ListItemIcon
                            width={rpx(48)}
                            icon="arrow-down-tray"
                        />
                        <ListItem.Content title={t("sharePoster.save")} />
                    </ListItem>

                    {!uri ? (
                        <ThemeText style={styles.noCover}>
                            {t("sharePoster.noCover")}
                        </ThemeText>
                    ) : null}
                </>
            )}
        />
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        previewWrap: {
            alignItems: "center",
            paddingTop: rpx(8),
            paddingBottom: rpx(8),
        },
        busyMask: {
            position: "absolute",
            top: 0,
            bottom: 0,
            left: 0,
            right: 0,
            alignItems: "center",
            justifyContent: "center",
        },
        pickTitle: {
            fontSize: rpx(22),
            opacity: 0.7,
            paddingHorizontal: rpx(32),
            paddingBottom: rpx(8),
        },
        pickScroll: {
            maxHeight: rpx(150),
            paddingHorizontal: rpx(24),
        },
        pickWrap: {
            flexDirection: "row",
            flexWrap: "wrap",
            gap: rpx(10),
            paddingVertical: rpx(6),
        },
        chip: {
            borderWidth: 1,
            borderRadius: rpx(18),
            paddingHorizontal: rpx(16),
            paddingVertical: rpx(6),
            maxWidth: "100%",
        },
        chipText: {
            fontSize: rpx(20),
        },
        noCover: {
            fontSize: rpx(22),
            paddingHorizontal: rpx(32),
            paddingTop: rpx(4),
            opacity: 0.6,
        },
    }),
);
