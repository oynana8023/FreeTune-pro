/**
 * MV 播放页
 *
 * 播放器用 react-native-video（ExoPlayer 后端），与音乐播放共用一套 ExoPlayer 体系，
 * 支持自定义 headers（网易 MV 链需要 Referer/UA）。
 *
 * 【取链规则】音源返回的 MV 地址带时效签名（约 2 秒失效），
 * 所以进页面才取、重试也重新取，任何缓存都会白屏。
 *
 * 布局随屏幕分档：
 *  - 竖屏：顶部 16:9 视频 + 下方信息 + 同曲其他版本
 *  - 横屏手机：视频铺满，控制按钮浮层
 *  - 横屏平板：视频居中限宽 1280，避免超宽屏拉成一条
 */
import Icon from "@ft/base/icon";
import ThemeText from "@ft/base/themeText";
import { listMusicMVs, resolveMvPlayUrl } from "@ft/core/mv";
import useOrientation, { useWindowSize } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate, useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { errorLog } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from "react-native";
import Video, { type VideoRef } from "react-native-video";

type PlayState = "loading" | "playing" | "error";

export default function MvDetail() {
    const { mvItem, musicItem } = useParams<"mv-detail">();
    const navigate = useNavigate();
    const { t } = useI18N();
    const palette = useConceptPalette();
    const orientation = useOrientation();
    const { width, height } = useWindowSize();
    const videoRef = useRef<VideoRef>(null);

    const [source, setSource] = useState<{
        uri: string;
        headers?: Record<string, string>;
    } | null>(null);
    const [state, setState] = useState<PlayState>("loading");
    const [related, setRelated] = useState<IMv.IMvItem[]>([]);
    const [paused, setPaused] = useState(false);
    const [failed, setFailed] = useState("");

    /** 现取播放地址：任何重试都重新走一次签名 */
    const loadSource = useCallback(async () => {
        setState("loading");
        setFailed("");
        try {
            const res = await resolveMvPlayUrl(mvItem);
            setSource({ uri: res.url, headers: res.headers });
            setState("playing");
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setFailed(msg);
            setState("error");
            errorLog("MV 取链失败", msg);
        }
    }, [mvItem]);

    useEffect(() => {
        loadSource();
    }, [loadSource]);

    /** 同曲其他版本：列表里除当前这条之外的前 4 条 */
    useEffect(() => {
        const anchor = mvItem.musicItem ?? musicItem;
        if (!anchor) {
            return;
        }
        let alive = true;
        listMusicMVs(anchor, 1).then(list => {
            if (!alive) return;
            setRelated(list.filter(item => item.id !== mvItem.id).slice(0, 4));
        });
        return () => {
            alive = false;
        };
    }, [mvItem, musicItem]);

    const isLandscape = orientation === "horizontal";
    const shortSide = Math.min(width, height);
    const isTablet = shortSide >= 600;

    /** 平板横屏把视频限制在 1280 宽以内，避免超宽屏拉成一条 */
    const videoBox = useMemo(() => {
        if (!isLandscape) {
            return { width, height: Math.round((width * 9) / 16) };
        }
        const maxW = isTablet ? Math.min(width, 1280) : width;
        return {
            width: maxW,
            height: isTablet
                ? Math.min(height, Math.round((maxW * 9) / 16))
                : height,
        };
    }, [isLandscape, isTablet, width, height]);

    return (
        <View style={styles.root}>
            <View
                style={[
                    styles.videoWrap,
                    isLandscape ? styles.videoWrapLandscape : null,
                ]}>
                <Video
                    ref={videoRef}
                    source={
                        source
                            ? { uri: source.uri, headers: source.headers }
                            : undefined
                    }
                    style={{ width: videoBox.width, height: videoBox.height }}
                    resizeMode="contain"
                    paused={paused || !source}
                    controls={false}
                    playInBackground={false}
                    onError={(e: any) => {
                        const msg =
                            e?.error?.localizedDescription ?? t("mv.error");
                        setFailed(String(msg));
                        setState("error");
                    }}
                    onLoad={() => setState("playing")}
                />
            </View>

            {state === "loading" ? (
                <View style={styles.centerMask}>
                    <ActivityIndicator color={palette.accent} />
                    <ThemeText style={styles.maskText}>{t("mv.loading")}</ThemeText>
                </View>
            ) : null}

            {state === "error" ? (
                <View style={styles.centerMask}>
                    <ThemeText style={styles.maskText}>{t("mv.error")}</ThemeText>
                    <ThemeText style={styles.maskSub}>{failed}</ThemeText>
                    <Pressable
                        onPress={loadSource}
                        style={[styles.retryBtn, { borderColor: palette.accent }]}>
                        <ThemeText style={{ color: palette.accent }}>
                            {t("mv.retry")}
                        </ThemeText>
                    </Pressable>
                </View>
            ) : null}

            <Pressable
                onPress={() => navigate(ROUTE_PATH.HOME)}
                style={[
                    styles.backBtn,
                    isLandscape ? styles.backBtnLandscape : null,
                ]}>
                <Icon name="arrow-left" size={rpx(36)} color="#FFFFFF" />
            </Pressable>
            <Pressable
                onPress={() => setPaused(p => !p)}
                style={[
                    styles.playBtn,
                    isLandscape ? styles.playBtnLandscape : null,
                ]}>
                <Icon
                    name={paused ? "play" : "pause"}
                    size={rpx(52)}
                    color="#FFFFFF"
                />
            </Pressable>

            {!isLandscape ? (
                <ScrollView
                    style={styles.infoScroll}
                    contentContainerStyle={styles.infoContent}>
                    <ThemeText fontSize="title" fontWeight="bold" numberOfLines={2}>
                        {mvItem.title}
                    </ThemeText>
                    <ThemeText style={styles.sub}>
                        {[
                            mvItem.artist,
                            mvItem.playCount ? `${mvItem.playCount}` : null,
                        ]
                            .filter(Boolean)
                            .join(" · ")}
                    </ThemeText>
                    {mvItem.desc ? (
                        <ThemeText style={styles.desc}>{mvItem.desc}</ThemeText>
                    ) : null}
                    {related.length ? (
                        <>
                            <ThemeText style={styles.relatedTitle}>
                                {t("mv.otherVersions")}
                            </ThemeText>
                            {related.map(item => (
                                <Pressable
                                    key={item.id}
                                    onPress={() =>
                                        navigate(ROUTE_PATH.MV_DETAIL, {
                                            mvItem: item,
                                            musicItem: item.musicItem,
                                        })
                                    }
                                    style={styles.relatedRow}>
                                    <ThemeText
                                        numberOfLines={1}
                                        style={styles.relatedText}>
                                        {item.title}
                                    </ThemeText>
                                </Pressable>
                            ))}
                        </>
                    ) : null}
                </ScrollView>
            ) : null}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        root: { flex: 1, backgroundColor: "#0E0B09" },
        videoWrap: { alignItems: "center", justifyContent: "flex-start" },
        videoWrapLandscape: { flex: 1, justifyContent: "center" },
        centerMask: {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: "center",
            justifyContent: "center",
        },
        maskText: { color: "#FFFFFF", marginTop: rpx(16) },
        maskSub: {
            color: "#B9AAA0",
            fontSize: rpx(22),
            marginTop: rpx(8),
            paddingHorizontal: rpx(40),
        },
        retryBtn: {
            marginTop: rpx(24),
            borderWidth: 1,
            borderRadius: rpx(20),
            paddingHorizontal: rpx(28),
            paddingVertical: rpx(10),
        },
        backBtn: {
            position: "absolute",
            left: rpx(24),
            top: rpx(24),
            width: rpx(72),
            height: rpx(72),
            alignItems: "center",
            justifyContent: "center",
        },
        backBtnLandscape: { top: 16, left: 16 },
        playBtn: {
            position: "absolute",
            left: "50%",
            top: "22%",
            marginLeft: -rpx(40),
            width: rpx(80),
            height: rpx(80),
            alignItems: "center",
            justifyContent: "center",
            opacity: 0.9,
        },
        playBtnLandscape: { top: "50%", marginTop: -32 },
        infoScroll: { flex: 1, backgroundColor: "#151110" },
        infoContent: { padding: rpx(24), paddingBottom: rpx(48) },
        sub: { marginTop: rpx(8), color: "#B9AAA0", fontSize: rpx(24) },
        desc: {
            marginTop: rpx(16),
            color: "#9C8E85",
            fontSize: rpx(22),
            lineHeight: rpx(32),
        },
        relatedTitle: {
            marginTop: rpx(28),
            marginBottom: rpx(8),
            color: "#FFFFFF",
            fontSize: rpx(24),
        },
        relatedRow: {
            paddingVertical: rpx(12),
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: "#2A2320",
        },
        relatedText: { color: "#D9CEC7", fontSize: rpx(24) },
    }),
);
