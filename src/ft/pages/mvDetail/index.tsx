/**
 * MV 播放页
 *
 * 播放器用 react-native-video（ExoPlayer 后端），与音乐播放共用一套 ExoPlayer 体系，
 * 支持自定义 headers（网易 MV 链需要 Referer/UA）。
 *
 * 【取链规则】音源返回的 MV 地址带时效签名（约 2 秒失效），
 * 所以进页面才取、重试也重新取，任何缓存都会白屏。
 *
 * 【控件】自绘一套：播放/暂停、可拖动进度条、当前时长/总时长、全屏键。
 * 全屏键不是只改布局：会调原生桥把画面锁成横屏并进沉浸式（藏状态栏/导航栏），
 * 退出全屏再锁回竖屏、恢复系统栏 —— 否则「全屏」在竖屏手机上只是把画面拉伸。
 *
 * 布局随屏幕分档：
 *  - 竖屏：顶部 16:9 视频 + 下方信息 + 同曲其他版本
 *  - 横屏手机：视频铺满，控件浮层
 *  - 横屏平板：视频居中限宽 1280，避免超宽屏拉成一条
 */
import Icon from "@ft/base/icon";
import StatusBar from "@ft/base/statusBar";
import ThemeText from "@ft/base/themeText";
import { listMusicMVs, resolveMvPlayUrl } from "@ft/core/mv";
import useOrientation, { useWindowSize } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate, useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { errorLog } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { useNavigation } from "@react-navigation/native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import Video, { type VideoRef } from "react-native-video";

import NativeSystem from "@/native/specs/NativeSystem";

type PlayState = "loading" | "playing" | "error";

/** 时间格式化：mm:ss（超过一小时才带小时） */
function fmt(seconds: number): string {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** 全屏 / 退出全屏图标（四角括线，与项目线性图标风格一致） */
function FullscreenGlyph({ size, active }: { size: number; active: boolean }) {
    const s = size;
    const stroke = "#FFFFFF";
    const w = Math.max(2, s / 12);
    const arm = s * 0.34;
    if (active) {
        // 向内收的四角
        return (
            <Svg width={s} height={s} viewBox={`0 0 ${s} ${s}`}>
                <Path
                    d={`M0 ${arm} L${arm} ${arm} L${arm} 0 M${s - arm} 0 L${s - arm} ${arm} L${s} ${arm} M0 ${s - arm} L${arm} ${s - arm} L${arm} ${s} M${s - arm} ${s} L${s - arm} ${s - arm} L${s} ${s - arm}`}
                    stroke={stroke}
                    strokeWidth={w}
                    fill="none"
                />
            </Svg>
        );
    }
    return (
        <Svg width={s} height={s} viewBox={`0 0 ${s} ${s}`}>
            <Path
                d={`M0 ${arm} L0 0 L${arm} 0 M${s - arm} 0 L${s} 0 L${s} ${arm} M0 ${s - arm} L0 ${s} L${arm} ${s} M${s - arm} ${s} L${s} ${s} L${s} ${s - arm}`}
                stroke={stroke}
                strokeWidth={w}
                fill="none"
            />
        </Svg>
    );
}

export default function MvDetail() {
    const { mvItem, musicItem } = useParams<"mv-detail">();
    const navigate = useNavigate();
    const navigation = useNavigation();
    const { t } = useI18N();
    const palette = useConceptPalette();
    const orientation = useOrientation();
    const { width, height } = useWindowSize();
    const videoRef = useRef<VideoRef>(null);
    /** 竖屏时返回键要压到状态栏下面，否则和系统状态栏叠在一起点不到 */
    const insets = useSafeAreaInsets();

    const [source, setSource] = useState<{
        uri: string;
        headers?: Record<string, string>;
    } | null>(null);
    const [state, setState] = useState<PlayState>("loading");
    const [related, setRelated] = useState<IMv.IMvItem[]>([]);
    const [paused, setPaused] = useState(false);
    const [failed, setFailed] = useState("");
    /** 全屏：锁横屏 + 沉浸式 + 藏信息区 */
    const [full, setFull] = useState(false);
    const [current, setCurrent] = useState(0);
    const [duration, setDuration] = useState(0);
    /** 拖动进度条时用本地值，避免被 onProgress 抢回去 */
    const [dragging, setDragging] = useState(false);
    const [dragValue, setDragValue] = useState(0);
    const barWidthRef = useRef(0);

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

    /** 进出全屏：锁方向 + 系统栏；离开页面务必还原 */
    const applyFullscreen = useCallback((next: boolean) => {
        setFull(next);
        try {
            // 退出全屏交回系统自动方向，别把用户强按在竖屏
            NativeSystem.setScreenOrientation(next ? "landscape" : "auto");
            NativeSystem.setImmersiveSystemBars(next);
        } catch {
            // 原生桥不可用（极端情况）时只做布局切换，不影响播放
        }
    }, []);

    useEffect(() => {
        return () => {
            try {
                NativeSystem.setImmersiveSystemBars(false);
                NativeSystem.setScreenOrientation("auto");
            } catch {
                // ignore
            }
        };
    }, []);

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

    const total = duration || Number(mvItem.duration ?? 0) || 0;
    const progress = total > 0 ? Math.min(1, current / total) : 0;
    const shownProgress = dragging ? dragValue : progress;

    const seekTo = (ratio: number) => {
        if (!total) return;
        const target = Math.max(0, Math.min(1, ratio)) * total;
        setCurrent(target);
        videoRef.current?.seek(target);
    };

    /** 触摸进度条：按下即定位，移动持续定位（点按也能跳） */
    const onBarTouch = (locationX: number) => {
        const w = barWidthRef.current;
        if (!w) return;
        seekTo(locationX / w);
    };

    const showInfo = !isLandscape && !full;

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" />
            <View
                style={[
                    styles.videoWrap,
                    isLandscape || full ? styles.videoWrapLandscape : null,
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
                    progressUpdateInterval={250}
                    onProgress={(e: any) => {
                        if (dragging) return;
                        setCurrent(Number(e?.currentTime ?? 0));
                    }}
                    onLoad={(e: any) => {
                        setState("playing");
                        setDuration(Number(e?.duration ?? 0));
                    }}
                    onEnd={() => {
                        setPaused(true);
                        setCurrent(total);
                    }}
                    onError={(e: any) => {
                        const msg =
                            e?.error?.localizedDescription ?? t("mv.error");
                        setFailed(String(msg));
                        setState("error");
                    }}
                />

                {/* 控制条：贴视频底部，横竖屏一致 */}
                {(state === "playing" || state === "loading") && source ? (
                    <View
                        style={[
                            styles.controlBar,
                            isLandscape || full
                                ? styles.controlBarWide
                                : styles.controlBarNarrow,
                        ]}>
                        <Pressable
                            hitSlop={10}
                            onPress={() => setPaused(p => !p)}
                            style={styles.ctrlBtn}>
                            <Icon
                                name={paused ? "play" : "pause"}
                                size={rpx(40)}
                                color="#FFFFFF"
                            />
                        </Pressable>
                        <ThemeText style={styles.timeText}>
                            {fmt(current)}
                        </ThemeText>
                        <Pressable
                            style={styles.barHit}
                            onLayout={e => {
                                barWidthRef.current =
                                    e.nativeEvent.layout.width;
                            }}
                            onPress={e => {
                                setDragging(true);
                                setDragValue(
                                    barWidthRef.current
                                        ? Math.min(
                                              1,
                                              e.nativeEvent.locationX /
                                                  barWidthRef.current,
                                          )
                                        : 0,
                                );
                                onBarTouch(e.nativeEvent.locationX);
                                setDragging(false);
                            }}
                            onTouchMove={e => {
                                setDragging(true);
                                const x = e.nativeEvent.locationX;
                                setDragValue(
                                    barWidthRef.current
                                        ? Math.max(
                                              0,
                                              Math.min(
                                                  1,
                                                  x / barWidthRef.current,
                                              ),
                                          )
                                        : 0,
                                );
                            }}
                            onTouchEnd={e => {
                                onBarTouch(e.nativeEvent.locationX);
                                setDragging(false);
                            }}>
                            <View style={styles.barTrack}>
                                <View
                                    style={[
                                        styles.barFill,
                                        {
                                            width: `${Math.round(
                                                shownProgress * 100,
                                            )}%`,
                                        },
                                    ]}
                                />
                                <View
                                    style={[
                                        styles.barDot,
                                        {
                                            left: `${Math.round(
                                                shownProgress * 100,
                                            )}%`,
                                        },
                                    ]}
                                />
                            </View>
                        </Pressable>
                        <ThemeText style={styles.timeText}>
                            {fmt(total)}
                        </ThemeText>
                        <Pressable
                            hitSlop={10}
                            onPress={() => applyFullscreen(!full)}
                            style={styles.ctrlBtn}>
                            <FullscreenGlyph size={rpx(34)} active={full} />
                        </Pressable>
                    </View>
                ) : null}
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

            {!full ? (
                <Pressable
                    onPress={() => navigation.goBack()}
                    style={[
                        styles.backBtn,
                        isLandscape || full
                            ? styles.backBtnLandscape
                            : { top: insets.top + rpx(8) },
                    ]}>
                    <Icon name="arrow-left" size={rpx(36)} color="#FFFFFF" />
                </Pressable>
            ) : null}

            {showInfo ? (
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
        controlBarWide: { bottom: 24 },
        controlBarNarrow: { bottom: 8 },
        controlBar: {
            position: "absolute",
            left: 0,
            right: 0,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(10),
            backgroundColor: "rgba(0,0,0,0.45)",
            zIndex: 10,
        },
        ctrlBtn: {
            width: rpx(64),
            height: rpx(64),
            alignItems: "center",
            justifyContent: "center",
        },
        timeText: { color: "#FFFFFF", fontSize: rpx(20), opacity: 0.85 },
        barHit: {
            flex: 1,
            height: rpx(48),
            justifyContent: "center",
            marginHorizontal: rpx(12),
        },
        barTrack: {
            height: rpx(6),
            borderRadius: rpx(3),
            backgroundColor: "rgba(255,255,255,0.28)",
            justifyContent: "center",
        },
        barFill: {
            height: rpx(6),
            borderRadius: rpx(3),
            backgroundColor: "#FFFFFF",
        },
        barDot: {
            position: "absolute",
            top: -rpx(5),
            width: rpx(16),
            height: rpx(16),
            borderRadius: rpx(8),
            marginLeft: -rpx(8),
            backgroundColor: "#FFFFFF",
        },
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
