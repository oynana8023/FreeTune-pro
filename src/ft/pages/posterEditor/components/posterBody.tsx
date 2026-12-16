/**
 * 分享海报内容（2.0）
 *
 * 渲染方式换成「真实 RN 视图 + react-native-view-shot 截图」：
 * SVG 手画不支持文本换行、模糊与字体特效，换成真实视图后
 * 字号/透明度/描边/投影/底图朦胧都是所见即所得。
 *
 * 底图：自动取当前歌手写真（getArtistImages），拿不到退回歌曲封面；
 * 「换一张」在已拉到的图里轮换，「选图」打开写真选择页。
 *
 * 歌词：从海报草稿里取（歌词选择页多选，最多 8 句），独立静态页选择。
 *
 * 保存：仍走 MediaStore（Pictures/FreeTune），相册立即可见；
 * 分享：expo-sharing 需要 file:// URI。
 */

import ListItem from "@ft/base/listItem";
import ThemeText from "@ft/base/themeText";
import { getArtistImages, type IArtistImage } from "@ft/core/artistImages";
import { useCurrentLyricItem } from "@ft/core/lyricManager";
import {
    DEFAULT_POSTER_OPTIONS,
    posterDraftsAtom,
    type IPosterOptions,
    type PosterEffect,
    type PosterFont,
    type PosterLayout,
    readPosterDraft,
    songKeyOf,
    writePosterDraft,
} from "@ft/core/posterDraft";
import useOrientation from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles, vh, vw } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import { Image as ExpoImage } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import * as Sharing from "expo-sharing";
import { useAtomValue } from "jotai";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from "react-native";
import { captureRef } from "react-native-view-shot";

import { saveImageToPictures } from "@/infra/sharedStorage";

interface ISharePosterProps {
    musicItem?: IMusic.IMusicItem;
    musicSheet?: IMusic.IMusicSheetItemBase & { musicList?: IMusic.IMusicItem[] };
    lyricLines?: string[];
}

const POSTER_W = 900;
const POSTER_H = 1200;
const WIDE_W = 1200;
const WIDE_H = 675;

const FONT_FAMILY: Record<PosterFont, string | undefined> = {
    system: undefined,
    serif: "serif",
    mono: "monospace",
};

const EFFECTS: PosterEffect[] = ["none", "shadow", "outline", "glow"];
const FONT_SCALES = [0.8, 1, 1.15, 1.3];
const TEXT_OPACITIES = [0.6, 0.75, 0.9, 1];
const BG_OPACITIES = [0.35, 0.55, 0.75, 1];
const BLURS = [0, 6, 12, 20];
const MASKS = [0, 0.2, 0.35, 0.55];

/**
 * 海报编辑内容（不含外壳）
 *
 * 首页/播放页/歌词页的「分享海报」是**全屏二级页**（pages/posterEditor），
 * 选歌词、选写真是它的三级页；这里只负责内容，外层由页面套 AppBar。
 * 旧的 bottom sheet 版本保留默认导出做兼容（面板注册仍在）。
 */
export function SharePosterBody({
    musicItem,
    musicSheet,
    lyricLines,
}: ISharePosterProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const navigate = useNavigate();
    const currentLine = useCurrentLyricItem();
    const captureHost = useRef<any>(null);
    const orientation = useOrientation();
    /** 横屏一律出横版海报（16:9），不再沿用草稿里的竖版设置 */
    const landscape = orientation === "horizontal";
    const [busy, setBusy] = useState(false);
    const [images, setImages] = useState<IArtistImage[]>([]);
    const [imageIndex, setImageIndex] = useState(0);

    const key = songKeyOf(musicItem ?? null);
    const drafts = useAtomValue(posterDraftsAtom);
    const draft = drafts[key];
    const options: IPosterOptions = draft?.options ?? DEFAULT_POSTER_OPTIONS;
    const lyrics = draft?.lyrics?.length
        ? draft.lyrics
        : lyricLines?.length
          ? lyricLines
          : currentLine?.lrc
            ? [currentLine.lrc]
            : [];

    const uri =
        draft?.bgUrl ??
        images[imageIndex]?.url ??
        musicItem?.artwork ??
        (musicSheet?.coverImg as string | undefined) ??
        (musicSheet?.artwork as string | undefined);

    const title = musicItem?.title ?? musicSheet?.title ?? "";
    const artist = musicItem
        ? musicItem.artist ?? ""
        : t("sharePoster.sheetCount", {
              count: String(
                  musicSheet?.musicList?.length ?? musicSheet?.worksNum ?? 0,
              ),
          });

    /** 写真只在单曲海报里自动拉；歌单海报用歌单封面 */
    useEffect(() => {
        if (!musicItem?.artist) return;
        let alive = true;
        getArtistImages(String(musicItem.artist))
            .then(list => {
                if (!alive || !list.length) return;
                setImages(list);
                setImageIndex(0);
                if (!readPosterDraft(key).bgUrl) {
                    writePosterDraft(key, { bgUrl: list[0]?.url });
                }
            })
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, [musicItem, key]);

    const setOptions = (patch: Partial<IPosterOptions>) => {
        const prev = readPosterDraft(key).options;
        writePosterDraft(key, { options: { ...prev, ...patch } });
    };

    const nextImage = () => {
        if (images.length < 2) {
            openImagePicker();
            return;
        }
        const next = (imageIndex + 1) % images.length;
        setImageIndex(next);
        writePosterDraft(key, { bgUrl: images[next]?.url });
    };

    const openImagePicker = () => {
        if (!musicItem) {
            Toast.warn(t("posterImage.needSong"));
            return;
        }
        navigate(ROUTE_PATH.POSTER_IMAGE_PICK, { musicItem });
    };

    const openLyricPicker = () => {
        navigate(ROUTE_PATH.POSTER_LYRIC_PICK, {
            musicItem,
            selected: lyrics,
        });
    };

    /** 截取海报视图 → PNG 临时文件（去掉 file:// 前缀） */
    const renderPng = () =>
        new Promise<string>((resolve, reject) => {
            const host = captureHost.current;
            if (!host) {
                reject(new Error("poster not ready"));
                return;
            }
            const isVertical = options.layout === "vertical";
            captureRef(host, {
                format: "png",
                quality: 1,
                width: isVertical ? POSTER_W : WIDE_W,
                height: isVertical ? POSTER_H : WIDE_H,
                result: "tmpfile",
            })
                .then(path => resolve(path.replace("file://", "")))
                .catch(reject);
        });

    const withBusy = async (task: (path: string) => Promise<void>) => {
        if (busy) return;
        setBusy(true);
        try {
            const path = await renderPng();
            await task(path);
        } catch (e: unknown) {
            Toast.warn(
                t("sharePoster.failed", { reason: (e as Error | undefined)?.message ?? String(e) }),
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
                await Sharing.shareAsync(`file://${path}`, {
                    mimeType: "image/png",
                    dialogTitle: t("sharePoster.share"),
                });
            } catch (e: unknown) {
                Toast.warn(
                    t("sharePoster.failed", { reason: (e as Error | undefined)?.message ?? String(e) }),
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

    const isVertical = !landscape && options.layout === "vertical";
    /** 预览宽度按屏幕取；横屏按可用高度换算，保证整张 16:9 海报不溢出 */
    const previewW = landscape
        ? Math.min(vw(42), vh(70) * (WIDE_W / WIDE_H))
        : Math.min(vw(86), rpx(420));
    const ratio = isVertical ? POSTER_H / POSTER_W : WIDE_H / WIDE_W;
    const previewH = previewW * ratio;
    const scale = previewW / (isVertical ? POSTER_W : WIDE_W);
    const baseFontSize = (isVertical ? 40 : 34) * options.fontScale;

    const textEffect = useMemo(() => {
        switch (options.effect) {
            case "shadow":
                return {
                    textShadowColor: "rgba(0,0,0,0.55)",
                    textShadowRadius: 10,
                    textShadowOffset: { width: 0, height: 2 },
                };
            case "glow":
                return {
                    textShadowColor: "rgba(255,255,255,0.55)",
                    textShadowRadius: 18,
                    textShadowOffset: { width: 0, height: 0 },
                };
            case "outline":
                return {
                    textShadowColor: "rgba(0,0,0,0.85)",
                    textShadowRadius: 3,
                    textShadowOffset: { width: 0, height: 0 },
                };
            default:
                return {};
        }
    }, [options.effect]);

    return (
        <>
                    <ScrollView
                        style={styles.bodyScroll}
                        contentContainerStyle={
                            landscape
                                ? styles.landscapeContent
                                : styles.bodyContent
                        }>
                        {/* 预览框：真实海报视图按比例缩放，截图取原始分辨率 */}
                        <View
                            style={[
                                styles.previewBox,
                                landscape ? styles.previewLandscape : null,
                                { width: previewW, height: previewH },
                            ]}>
                            <View
                                ref={captureHost}
                                collapsable={false}
                                style={[
                                    styles.canvas,
                                    {
                                        width: isVertical ? POSTER_W : WIDE_W,
                                        height: isVertical ? POSTER_H : WIDE_H,
                                        transform: [{ scale }],
                                        transformOrigin: "top left",
                                    },
                                ]}>
                                {uri ? (
                                    <View
                                        style={[
                                            StyleSheet.absoluteFill,
                                            { opacity: options.bgOpacity },
                                        ]}>
                                        <ExpoImage
                                            source={{ uri }}
                                            style={StyleSheet.absoluteFill}
                                            contentFit="cover"
                                            blurRadius={options.blur}
                                        />
                                    </View>
                                ) : (
                                    <View
                                        style={[
                                            StyleSheet.absoluteFill,
                                            { backgroundColor: "#2A211C" },
                                        ]}
                                    />
                                )}
                                <LinearGradient
                                    colors={[
                                        "rgba(0,0,0,0)",
                                        `rgba(0,0,0,${options.mask})`,
                                        `rgba(0,0,0,${Math.min(0.85, options.mask + 0.3)})`,
                                    ]}
                                    locations={[0, 0.55, 1]}
                                    style={StyleSheet.absoluteFill}
                                />

                                {isVertical ? (
                                    <View style={styles.contentColumn}>
                                        <View style={{ opacity: options.textOpacity }}>
                                            {lyrics.slice(0, 8).map((line, index) => (
                                                <Text
                                                    key={`${index}-${line}`}
                                                    style={[
                                                        styles.lyricLine,
                                                        {
                                                            fontSize: baseFontSize,
                                                            lineHeight: baseFontSize * 1.45,
                                                            fontFamily: FONT_FAMILY[options.font],
                                                        },
                                                        textEffect,
                                                    ]}>
                                                    {line}
                                                </Text>
                                            ))}
                                        </View>
                                        <View style={styles.titleBlock}>
                                            <Text
                                                numberOfLines={2}
                                                style={[
                                                    styles.posterTitle,
                                                    {
                                                        fontFamily: FONT_FAMILY[options.font],
                                                        opacity: options.textOpacity,
                                                    },
                                                    textEffect,
                                                ]}>
                                                {title}
                                            </Text>
                                            <Text
                                                style={[
                                                    styles.posterArtist,
                                                    { opacity: options.textOpacity * 0.85 },
                                                ]}>
                                                {artist}
                                            </Text>
                                        </View>
                                        <View
                                            style={[
                                                styles.brandRow,
                                                { opacity: options.textOpacity * 0.8 },
                                            ]}>
                                            <Text style={styles.brand}>FreeTune</Text>
                                            <Text style={styles.slogan}>
                                                {t("sharePoster.slogan")}
                                            </Text>
                                        </View>
                                    </View>
                                ) : (
                                    <View style={styles.wideRow}>
                                        <View style={styles.wideImageSlot} />
                                        <View
                                            style={[
                                                styles.wideContent,
                                                { opacity: options.textOpacity },
                                            ]}>
                                            <View>
                                                {lyrics.slice(0, 8).map((line, index) => (
                                                    <Text
                                                        key={`${index}-${line}`}
                                                        numberOfLines={2}
                                                        style={[
                                                            styles.lyricLine,
                                                            {
                                                                fontSize: baseFontSize,
                                                                lineHeight: baseFontSize * 1.5,
                                                                fontFamily: FONT_FAMILY[options.font],
                                                            },
                                                            textEffect,
                                                        ]}>
                                                        {line}
                                                    </Text>
                                                ))}
                                            </View>
                                            <View style={styles.wideTitleBlock}>
                                                <Text
                                                    numberOfLines={1}
                                                    style={[
                                                        styles.posterTitle,
                                                        {
                                                            fontFamily: FONT_FAMILY[options.font],
                                                        },
                                                        textEffect,
                                                    ]}>
                                                    {title}
                                                </Text>
                                                <Text style={styles.posterArtist}>{artist}</Text>
                                                <Text style={styles.brand}>FreeTune</Text>
                                            </View>
                                        </View>
                                    </View>
                                )}
                            </View>
                            {busy ? (
                                <View style={styles.busyMask}>
                                    <ActivityIndicator color={palette.accent} />
                                </View>
                            ) : null}
                        </View>

                        <View
                            style={
                                landscape
                                    ? styles.optionsColumn
                                    : styles.optionsColumnPortrait
                            }>
                        {landscape ? null : <ChipRow
                            label={t("poster2.layout")}
                            options={[
                                { key: "vertical", text: t("poster2.vertical") },
                                { key: "horizontal", text: t("poster2.horizontal") },
                            ]}
                            value={isVertical ? "vertical" : "horizontal"}
                            onSelect={next => setOptions({ layout: next as PosterLayout })}
                        />}
                        <ChipRow
                            label={t("poster2.background")}
                            options={BLURS.map(blur => ({
                                key: String(blur),
                                text: blur === 0 ? t("poster2.clear") : `${blur}`,
                            }))}
                            value={String(options.blur)}
                            onSelect={next => setOptions({ blur: Number(next) })}
                        />
                        <ChipRow
                            label={t("poster2.bgOpacity")}
                            options={BG_OPACITIES.map(v => ({
                                key: String(v),
                                text: `${Math.round(v * 100)}%`,
                            }))}
                            value={String(options.bgOpacity)}
                            onSelect={next => setOptions({ bgOpacity: Number(next) })}
                        />
                        <View style={styles.imageRow}>
                            <Pressable hitSlop={8} onPress={nextImage} style={styles.imageBtn}>
                                <ThemeText style={{ color: palette.accent }}>
                                    {t("poster2.nextImage")}
                                </ThemeText>
                            </Pressable>
                            <Pressable hitSlop={8} onPress={openImagePicker} style={styles.imageBtn}>
                                <ThemeText style={{ color: palette.accent }}>
                                    {t("poster2.pickImage")}
                                </ThemeText>
                            </Pressable>
                            <Pressable hitSlop={8} onPress={openLyricPicker} style={styles.imageBtn}>
                                <ThemeText style={{ color: palette.accent }}>
                                    {t("poster2.pickLyric", {
                                        count: String(lyrics.length),
                                    })}
                                </ThemeText>
                            </Pressable>
                        </View>

                        <ChipRow
                            label={t("poster2.font")}
                            options={[
                                { key: "system", text: t("poster2.fontSystem") },
                                { key: "serif", text: t("poster2.fontSerif") },
                                { key: "mono", text: t("poster2.fontMono") },
                            ]}
                            value={options.font}
                            onSelect={next => setOptions({ font: next as PosterFont })}
                        />
                        <ChipRow
                            label={t("poster2.fontSize")}
                            options={FONT_SCALES.map(v => ({
                                key: String(v),
                                text: `${Math.round(v * 100)}%`,
                            }))}
                            value={String(options.fontScale)}
                            onSelect={next => setOptions({ fontScale: Number(next) })}
                        />
                        <ChipRow
                            label={t("poster2.textOpacity")}
                            options={TEXT_OPACITIES.map(v => ({
                                key: String(v),
                                text: `${Math.round(v * 100)}%`,
                            }))}
                            value={String(options.textOpacity)}
                            onSelect={next => setOptions({ textOpacity: Number(next) })}
                        />
                        <ChipRow
                            label={t("poster2.effect")}
                            options={EFFECTS.map(effect => ({
                                key: effect,
                                text: t(`poster2.effect.${effect}` as never),
                            }))}
                            value={options.effect}
                            onSelect={next => setOptions({ effect: next as PosterEffect })}
                        />
                        <ChipRow
                            label={t("poster2.mask")}
                            options={MASKS.map(v => ({
                                key: String(v),
                                text: `${Math.round(v * 100)}%`,
                            }))}
                            value={String(options.mask)}
                            onSelect={next => setOptions({ mask: Number(next) })}
                        />

                        <ListItem withHorizontalPadding onPress={onShare}>
                            <ListItem.ListItemIcon width={rpx(48)} icon="arrow-up-tray" />
                            <ListItem.Content title={t("sharePoster.share")} />
                        </ListItem>
                        <ListItem withHorizontalPadding onPress={onSave}>
                            <ListItem.ListItemIcon width={rpx(48)} icon="arrow-down-tray" />
                            <ListItem.Content title={t("sharePoster.save")} />
                        </ListItem>
                        </View>
                    </ScrollView>
        </>
    );
}

/** 一行选项芯片：比滑块更好点、也更好看 */
function ChipRow({
    label,
    options,
    value,
    onSelect,
}: {
    label: string;
    options: Array<{ key: string; text: string }>;
    value: string;
    onSelect: (key: string) => void;
}) {
    const palette = useConceptPalette();
    return (
        <View style={styles.optionBlock}>
            <ThemeText style={styles.optionLabel}>{label}</ThemeText>
            <View style={styles.chipWrap}>
                {options.map(option => {
                    const active = option.key === value;
                    return (
                        <Pressable hitSlop={8}
                            key={option.key}
                            onPress={() => onSelect(option.key)}
                            style={[
                                styles.chip,
                                {
                                    borderColor: active ? palette.accent : palette.divider,
                                    backgroundColor: active
                                        ? `${palette.accent}1F`
                                        : "transparent",
                                },
                            ]}>
                            <ThemeText
                                style={{
                                    fontSize: rpx(20),
                                    color: active ? palette.accent : palette.text,
                                }}>
                                {option.text}
                            </ThemeText>
                        </Pressable>
                    );
                })}
            </View>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        bodyScroll: { flex: 1 },
        bodyContent: { paddingBottom: rpx(24) },
        landscapeContent: {
            flexDirection: "row",
            alignItems: "flex-start",
            paddingVertical: rpx(20),
            paddingHorizontal: rpx(24),
        },
        optionsColumn: { flex: 1, minWidth: 0 },
        optionsColumnPortrait: { width: "100%" },
        previewLandscape: {
            alignSelf: "flex-start",
            marginRight: rpx(28),
            marginVertical: 0,
        },
        previewBox: {
            alignSelf: "center",
            marginVertical: rpx(12),
            borderRadius: rpx(12),
            overflow: "hidden",
            backgroundColor: "#1B1512",
        },
        canvas: { backgroundColor: "#1B1512" },
        contentColumn: {
            flex: 1,
            justifyContent: "flex-end",
            paddingHorizontal: 56,
            paddingBottom: 54,
        },
        titleBlock: { marginTop: 36 },
        lyricLine: { color: "#FFFFFF", fontWeight: "600" },
        posterTitle: { color: "#FFFFFF", fontSize: 58, fontWeight: "800" },
        posterArtist: { color: "#E8DED6", fontSize: 30, marginTop: 10 },
        brandRow: {
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "flex-end",
            marginTop: 40,
            borderTopWidth: 1,
            borderTopColor: "rgba(255,255,255,0.3)",
            paddingTop: 18,
        },
        brand: { color: "#FFFFFF", fontSize: 28, fontWeight: "700" },
        slogan: { color: "#D8CEC6", fontSize: 22 },
        wideRow: { flex: 1, flexDirection: "row" },
        wideImageSlot: { width: "56%" },
        wideContent: {
            flex: 1,
            paddingHorizontal: 48,
            paddingVertical: 56,
            backgroundColor: "rgba(20,15,12,0.4)",
            justifyContent: "space-between",
        },
        wideTitleBlock: { marginTop: 24 },
        optionBlock: { paddingHorizontal: rpx(24), paddingTop: rpx(12) },
        optionLabel: { fontSize: rpx(20), opacity: 0.6 },
        chipWrap: {
            flexDirection: "row",
            flexWrap: "wrap",
            gap: rpx(8),
            marginTop: rpx(8),
        },
        chip: {
            borderWidth: 1,
            borderRadius: rpx(16),
            paddingHorizontal: rpx(14),
            paddingVertical: rpx(6),
        },
        imageRow: {
            flexDirection: "row",
            flexWrap: "wrap",
            gap: rpx(12),
            paddingHorizontal: rpx(24),
            paddingTop: rpx(12),
        },
        imageBtn: {
            borderWidth: 1,
            borderRadius: rpx(16),
            paddingHorizontal: rpx(16),
            paddingVertical: rpx(8),
        },
        busyMask: {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "rgba(0,0,0,0.15)",
        },
    }),
);
