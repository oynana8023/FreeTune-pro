/**
 * 分享海报面板
 *
 * 不引上游那套模板与图片资源，也不引 `react-native-view-shot`（要动原生出包链路）：
 * 海报用 `react-native-svg` 现画，导出走 Svg 自带的 `toDataURL`（原生侧栅格化），
 * 再落盘成 PNG，分享用 expo-sharing、保存用相册工具。
 *
 * 配色全部取 `useConceptPalette()`：底色是暖阳渐变，强调色是 accent，
 * 与 App 内其它页面同一套色板，换主题时海报跟着变。
 */
import { CachesDirectoryPath, writeFile } from "@dr.pogodin/react-native-fs";
import ListItem from "@ft/base/listItem";
import ThemeText from "@ft/base/themeText";
import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { saveToGallery } from "@ft/utils/fileUtils";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import {
    POSTER_H,
    POSTER_W,
    clampPosterLyric,
    clampPosterTitle,
} from "@ft/utils/shareModel";
import Toast from "@ft/utils/toast";
import * as Sharing from "expo-sharing";
import React, { useMemo, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import Svg, {
    Defs,
    Image as SvgImage,
    LinearGradient,
    Rect,
    Stop,
    Text as SvgText,
} from "react-native-svg";


interface ISharePosterProps {
    /** 单曲海报 */
    musicItem?: IMusic.IMusicItem;
    /** 歌单海报（与单曲二选一） */
    musicSheet?: IMusic.IMusicSheetItemBase & { musicList?: IMusic.IMusicItem[] };
    /** 歌词海报：把词句压在封面上（与上面两种版式互斥） */
    lyricLines?: string[];
}

/** 画布尺寸：3:4，微信/小红书都能直接看 */


function artworkUri(artwork?: string): string | undefined {
    return artwork || undefined;
}


export default function SharePoster({ musicItem, musicSheet, lyricLines }: ISharePosterProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const svgRef = useRef<Svg>(null);
    const [busy, setBusy] = useState(false);

    /** 单曲与歌单共用一套版式：主标题 / 副信息 / 底注 */
    const uri = artworkUri(
        musicItem?.artwork ?? (musicSheet?.coverImg as string | undefined) ?? (musicSheet?.artwork as string | undefined),
    );

    const title = musicItem?.title ?? musicSheet?.title ?? "";
    const artist = musicItem
        ? (musicItem.artist ?? "")
        : t("sharePoster.sheetCount", {
            count: String(musicSheet?.musicList?.length ?? musicSheet?.worksNum ?? 0),
        });
    const album = musicItem?.album ?? (musicItem ? "" : (t("sharePoster.sheetType")));

    /** 标题过长时按字符数截断——SVG 文本没有自动换行，截断比溢出好看 */
    const displayTitle = useMemo(() => clampPosterTitle(title), [title]);

    /** 歌词海报：最多取 6 句、每句按字数截断，避免溢出封面色块 */
    const posterLyric = useMemo(() => clampPosterLyric(lyricLines), [lyricLines]);
    const lyricMode = posterLyric.length > 0;

    /** 把当前 SVG 栅格化成 base64 PNG 并落盘，返回文件路径 */
    const renderPng = () =>
        new Promise<string>((resolve, reject) => {
            const svg = svgRef.current;
            if (!svg) {
                reject(new Error("poster not ready"));
                return;
            }
            svg.toDataURL(async base64 => {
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
            }, { width: POSTER_W, height: POSTER_H });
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
            Toast.warn(t("sharePoster.failed", { reason: e?.message ?? e }));
        } finally {
            setBusy(false);
        }
    };

    const onShare = () =>
        withBusy(async path => {
            if (!(await Sharing.isAvailableAsync())) {
                Toast.warn(t("sharePoster.shareUnavailable"));
                return;
            }
            await Sharing.shareAsync(path, {
                mimeType: "image/png",
                dialogTitle: t("sharePoster.share"),
            });
        });

    const onSave = () =>
        withBusy(async path => {
            await saveToGallery(path);
            Toast.success(t("sharePoster.saved"));
        });

    return (
        <PanelBase
            renderBody={() => (
                <>
                    <PanelHeader hideButtons title={t("sharePoster.title")} />
                    <View style={styles.previewWrap}>
                        <Svg
                            ref={svgRef}
                            width={rpx(420)}
                            height={rpx(560)}
                            viewBox={`0 0 ${POSTER_W} ${POSTER_H}`}>
                            <Defs>
                                <LinearGradient id="posterBg" x1="0" y1="0" x2="1" y2="1">
                                    <Stop offset="0" stopColor={palette.gradient[0]} />
                                    <Stop offset="1" stopColor={palette.gradient[2] ?? palette.gradient[1]} />
                                </LinearGradient>
                                <LinearGradient id="posterVeil" x1="0" y1="0" x2="0" y2="1">
                                    <Stop offset="0" stopColor="#000000" stopOpacity="0" />
                                    <Stop offset="1" stopColor="#000000" stopOpacity="0.45" />
                                </LinearGradient>
                            </Defs>

                            <Rect x="0" y="0" width={POSTER_W} height={POSTER_H} fill="url(#posterBg)" />

                            {/* 封面 + 底部压暗，保证白字压在图上仍可读 */}
                            <SvgImage
                                x={60}
                                y={120}
                                width={POSTER_W - 120}
                                height={POSTER_W - 120}
                                href={uri ? { uri } : undefined}
                                preserveAspectRatio="xMidYMid slice"
                            />
                            <Rect
                                x={60}
                                y={120}
                                width={POSTER_W - 120}
                                height={POSTER_W - 120}
                                fill="url(#posterVeil)"
                            />

                            <SvgText
                                x={60}
                                y={POSTER_W + 110}
                                fill={palette.text}
                                fontSize={54}
                                fontWeight="bold">
                                {displayTitle}
                            </SvgText>
                            <SvgText x={60} y={POSTER_W + 180} fill={palette.textSecondary} fontSize={34}>
                                {artist}
                            </SvgText>
                            {lyricMode
                                ? posterLyric.map((line, index) => (
                                    <SvgText
                                        key={`${index}-${line}`}
                                        x={60}
                                        y={POSTER_W + 236 + index * 60}
                                        fill={palette.textSecondary}
                                        fontSize={32}>
                                        {line}
                                    </SvgText>
                                ))
                                : album ? (
                                    <SvgText x={60} y={POSTER_W + 236} fill={palette.textTertiary} fontSize={28}>
                                        {album}
                                    </SvgText>
                                ) : null}

                            <Rect x={60} y={POSTER_H - 150} width={110} height={6} rx={3} fill={palette.accent} />
                            <SvgText x={60} y={POSTER_H - 90} fill={palette.text} fontSize={34} fontWeight="bold">
                                FreeTune
                            </SvgText>
                            <SvgText x={60} y={POSTER_H - 48} fill={palette.textTertiary} fontSize={24}>
                                {t("sharePoster.slogan")}
                            </SvgText>
                        </Svg>
                        {busy ? (
                            <View style={styles.busyMask}>
                                <ActivityIndicator color={palette.accent} />
                            </View>
                        ) : null}
                    </View>

                    <ListItem withHorizontalPadding onPress={onShare}>
                        <ListItem.ListItemIcon width={rpx(48)} icon="arrow-up-tray" />
                        <ListItem.Content title={t("sharePoster.share")} />
                    </ListItem>
                    <ListItem withHorizontalPadding onPress={onSave}>
                        <ListItem.ListItemIcon width={rpx(48)} icon="arrow-down-tray" />
                        <ListItem.Content title={t("sharePoster.save")} />
                    </ListItem>

                    {!uri ? (
                        <ThemeText style={styles.noCover}>{t("sharePoster.noCover")}</ThemeText>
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
        paddingVertical: rpx(16),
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
    noCover: {
        fontSize: rpx(22),
        paddingHorizontal: rpx(32),
        paddingTop: rpx(4),
        opacity: 0.6,
    },
    }),
);
