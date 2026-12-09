/**
 * MV 播放页（真全屏）
 *
 * 播放器用 react-native-video（ExoPlayer 后端），与音乐播放共用一套 ExoPlayer 体系，
 * 支持自定义 headers（网易 MV 链需要 Referer/UA）。
 *
 * 【取链规则】音源返回的 MV 地址带时效签名（约 2 秒失效），
 * 所以进页面才取、重试也重新取，任何缓存都会白屏。
 *
 * 【画面】视频按原始比例整幅显示（resizeMode="contain"）——竖屏也看完整画面，
 * 不再裁掉上下/左右；黑边来自画面比例差，不是「只占一半」。
 * 进页面即进沉浸式（藏状态栏/导航栏）；全屏键把方向锁成横屏并进入纯画面全屏
 * （藏顶栏与评论抽屉，只留浮层控制条，等同视频软件的全屏）。
 *
 * 【评论】竖屏时底部升起评论抽屉（同曲评论，可直接边看边刷），视频在抽屉背后继续整屏播放；
 * 横屏默认收起抽屉，点控制条上的评论键可浮出。
 *
 * 布局分档：
 *  - 竖屏：整屏视频 + 半屏评论抽屉（可收起）
 *  - 横屏：整屏视频，抽屉默认收起
 *  - 横屏平板：视频限宽 1280 居中，避免超宽屏拉成一条
 */
import Icon from "@ft/base/icon";
import ListEmpty from "@ft/base/listEmpty";
import ListFooter from "@ft/base/listFooter";
import StatusBar from "@ft/base/statusBar";
import ThemeText from "@ft/base/themeText";
import { listMusicMVs, resolveMvPlayUrl } from "@ft/core/mv";
import useOrientation, { useWindowSize } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import Comment from "@ft/pages/musicComments/comment";
import useComments from "@ft/pages/musicComments/useComments";
import { ROUTE_PATH, useNavigate, useParams } from "@ft/router";
import { RequestStateCode } from "@ft/tokens/commonConst";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { errorLog } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { useNavigation } from "@react-navigation/native";
import { FlashList } from "@shopify/flash-list";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Modal,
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
    /** 全屏浮层里的第二个播放器：独立 ref，进出全屏靠 resumeRef 对齐进度 */
    const fullVideoRef = useRef<VideoRef>(null);
    const resumeRef = useRef(0);
    /** 沉浸式下 insets 仍给顶部留一点呼吸，避免标题贴边 */
    const insets = useSafeAreaInsets();

    const [source, setSource] = useState<{
        uri: string;
        headers?: Record<string, string>;
    } | null>(null);
    const [state, setState] = useState<PlayState>("loading");
    const [related, setRelated] = useState<IMv.IMvItem[]>([]);
    const [paused, setPaused] = useState(false);
    const [failed, setFailed] = useState("");
    /** 全屏键：锁横屏（画面本身已整屏铺满，这里只管方向） */
    const [full, setFull] = useState(false);
    const [current, setCurrent] = useState(0);
    const [duration, setDuration] = useState(0);
    /** 拖动进度条时用本地值，避免被 onProgress 抢回去 */
    const [dragging, setDragging] = useState(false);
    const [dragValue, setDragValue] = useState(0);
    const barWidthRef = useRef(0);

    const isLandscape = orientation === "horizontal";
    const shortSide = Math.min(width, height);
    const isTablet = shortSide >= 600;

    /** 评论抽屉：竖屏默认展开，横屏默认收起以露出整屏画面 */
    const [sheetOpen, setSheetOpen] = useState(!isLandscape);

    useEffect(() => {
        setSheetOpen(!isLandscape);
    }, [isLandscape]);

    /** 评论对象：优先路由带来的歌曲，缺省退到 MV 自带的歌曲 */
    const commentTarget = (musicItem ?? mvItem?.musicItem) as
        | IMusic.IMusicItem
        | undefined;
    const [commentState, comments, loadMore] = useComments(
        commentTarget ?? ({ id: "", platform: "" } as IMusic.IMusicItem),
    );

    /** 现取播放地址：任何重试都重新走一次签名 */
    const loadSource = useCallback(async () => {
        if (!mvItem) {
            return;
        }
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
        const anchor = mvItem?.musicItem ?? musicItem;
        if (!anchor || !mvItem) {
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

    /** 进页面就沉浸式：整屏布满手机，状态栏/导航栏都不占位置 */
    useEffect(() => {
        try {
            NativeSystem.setImmersiveSystemBars(true);
        } catch {
            // 原生桥不可用时只做布局，不影响播放
        }
        return () => {
            try {
                NativeSystem.setImmersiveSystemBars(false);
                NativeSystem.setScreenOrientation("auto");
            } catch {
                // ignore
            }
        };
    }, []);

    /** 全屏键：进真正的整屏全屏（Modal 覆盖侧栏与页面外壳），锁横屏 */
    const toggleFullscreen = useCallback(() => {
        const next = !full;
        resumeRef.current = current;
        setFull(next);
        if (next) {
            setSheetOpen(false);
        } else {
            // 退出全屏：把内层视频对齐到浮层里播到的位置
            setTimeout(() => videoRef.current?.seek(current), 0);
        }
        try {
            NativeSystem.setScreenOrientation(next ? "landscape" : "auto");
            NativeSystem.setImmersiveSystemBars(true);
        } catch {
            // ignore
        }
    }, [full, current]);

    const total = duration || Number(mvItem?.duration ?? 0) || 0;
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

    /** 抽屉高度：竖屏约半屏，横屏略高一点好读评论 */
    const sheetHeight = useMemo(() => {
        if (!sheetOpen) return 0;
        if (isLandscape) {
            return Math.round(height * (isTablet ? 0.42 : 0.52));
        }
        return Math.round(height * 0.46);
    }, [sheetOpen, isLandscape, isTablet, height]);

    if (!mvItem) {
        return (
            <View style={styles.root}>
                <StatusBar barStyle="light-content" />
                <View style={styles.centerMask}>
                    <ThemeText style={styles.maskText}>
                        {t("mv.notFound")}
                    </ThemeText>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <StatusBar barStyle="light-content" />

            {/* 视频：整屏铺满（cover）；平板限宽居中，避免超宽屏拉成一条 */}
            <Video
                ref={videoRef}
                source={
                    source
                        ? { uri: source.uri, headers: source.headers }
                        : undefined
                }
                style={
                    isTablet
                        ? [
                              styles.videoTablet,
                              { width: Math.min(width, 1280), height },
                          ]
                        : styles.videoFill
                }
                resizeMode="contain"
                paused={paused || full || !source}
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
                    const msg = e?.error?.localizedDescription ?? t("mv.error");
                    setFailed(String(msg));
                    setState("error");
                }}
            />

            {/* 顶部渐隐，保证返回键与标题在亮画面上也看得清 */}
            <View style={styles.topScrim} pointerEvents="none" />

            <View
                style={[
                    styles.topBar,
                    { top: insets.top + rpx(8) },
                    full ? styles.hidden : null,
                ]}
                pointerEvents={full ? "none" : "auto"}>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("common.back")}
                    hitSlop={12}
                    onPress={() => navigation.goBack()}
                    style={styles.backBtn}>
                    <Icon name="arrow-left" size={rpx(36)} color="#FFFFFF" />
                </Pressable>
                <View style={styles.topTitle}>
                    <ThemeText numberOfLines={1} style={styles.topTitleText}>
                        {mvItem.title}
                    </ThemeText>
                    {mvItem.artist ? (
                        <ThemeText
                            numberOfLines={1}
                            style={styles.topArtistText}>
                            {mvItem.artist}
                        </ThemeText>
                    ) : null}
                </View>
            </View>

            {/* 底部渐隐 + 控制条（跟随抽屉高度上移） */}
            {!full && (state === "playing" || state === "loading") && source ? (
                <>
                    <View
                        style={[
                            styles.bottomScrim,
                            { bottom: sheetOpen ? sheetHeight : 0 },
                        ]}
                        pointerEvents="none"
                    />
                    <View
                        style={[
                            styles.controlBar,
                            {
                                bottom:
                                    (sheetOpen ? sheetHeight : 0) +
                                    insets.bottom +
                                    rpx(10),
                            },
                        ]}>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("musicBar.playPause")}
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
                            accessibilityRole="button"
                            accessibilityLabel={
                                sheetOpen ? t("mv.hideComments") : t("mv.comments")
                            }
                            hitSlop={10}
                            onPress={() => setSheetOpen(v => !v)}
                            style={styles.ctrlBtn}>
                            <Icon
                                name={sheetOpen ? "minus" : "chat-bubble-oval-left-ellipsis"}
                                size={rpx(34)}
                                color="#FFFFFF"
                            />
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("mv.fullscreen")}
                            hitSlop={10}
                            onPress={toggleFullscreen}
                            style={styles.ctrlBtn}>
                            <FullscreenGlyph size={rpx(34)} active={full} />
                        </Pressable>
                    </View>
                </>
            ) : null}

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
                        accessibilityRole="button"
                        onPress={loadSource}
                        style={[styles.retryBtn, { borderColor: palette.accent }]}>
                        <ThemeText style={{ color: palette.accent }}>
                            {t("mv.retry")}
                        </ThemeText>
                    </Pressable>
                </View>
            ) : null}

            {/* 评论抽屉：视频在它背后继续整屏播放 */}
            {sheetOpen && !full ? (
                <View
                    style={[
                        styles.sheet,
                        {
                            height: sheetHeight,
                            backgroundColor: palette.surface,
                            borderColor: palette.divider,
                        },
                    ]}>
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("mv.hideComments")}
                        onPress={() => setSheetOpen(false)}
                        style={styles.sheetGrab}>
                        <View
                            style={[
                                styles.sheetGrabBar,
                                { backgroundColor: palette.textTertiary },
                            ]}
                        />
                    </Pressable>
                    <FlashList
                        data={comments}
                        keyExtractor={(item, index) =>
                            `${item.nickName ?? "c"}-${index}`
                        }
                        renderItem={({ item }) => <Comment comment={item} />}
                        ListHeaderComponent={
                            <>
                                {mvItem.desc ? (
                                    <ThemeText style={[styles.desc, { color: palette.textSecondary }]}>
                                        {mvItem.desc}
                                    </ThemeText>
                                ) : null}
                                {related.length ? (
                                    <>
                                        <ThemeText style={[styles.relatedTitle, { color: palette.text }]}>
                                            {t("mv.otherVersions")}
                                        </ThemeText>
                                        <ScrollView
                                            horizontal
                                            showsHorizontalScrollIndicator={false}
                                            contentContainerStyle={
                                                styles.relatedRow
                                            }>
                                            {related.map(item => (
                                                <Pressable
                                                    key={item.id}
                                                    accessibilityRole="button"
                                                    onPress={() =>
                                                        navigate(
                                                            ROUTE_PATH.MV_DETAIL,
                                                            {
                                                                mvItem: item,
                                                                musicItem:
                                                                    item.musicItem,
                                                            },
                                                        )
                                                    }
                                                    style={[
                                                        styles.relatedChip,
                                                        {
                                                            borderColor:
                                                                palette.divider,
                                                        },
                                                    ]}>
                                                    <ThemeText
                                                        numberOfLines={1}
                                                        style={[styles.relatedText, { color: palette.textSecondary }]}>
                                                        {item.title}
                                                    </ThemeText>
                                                </Pressable>
                                            ))}
                                        </ScrollView>
                                    </>
                                ) : null}
                                <ThemeText style={[styles.commentsTitle, { color: palette.text }]}>
                                    {t("mv.comments")}
                                </ThemeText>
                            </>
                        }
                        ListEmptyComponent={
                            commentTarget ? (
                                <ListEmpty
                                    state={commentState}
                                    onRetry={loadMore}
                                />
                            ) : (
                                <ThemeText style={[styles.emptyText, { color: palette.textSecondary }]}>
                                    {t("mv.commentsUnsupported")}
                                </ThemeText>
                            )
                        }
                        ListFooterComponent={
                            comments.length ? (
                                <ListFooter
                                    state={commentState}
                                    onRetry={loadMore}
                                />
                            ) : null
                        }
                        onEndReachedThreshold={0.2}
                        onEndReached={() => {
                            if (
                                commentState === RequestStateCode.IDLE ||
                                commentState === RequestStateCode.PARTLY_DONE
                            ) {
                                loadMore();
                            }
                        }}
                        contentContainerStyle={styles.sheetContent}
                    />
                </View>
            ) : null}

            {/* 真全屏浮层：Modal 盖住整个屏幕（含桌面侧栏），只留画面与浮层控制条 */}
            <Modal
                visible={full}
                transparent={false}
                animationType="fade"
                statusBarTranslucent
                presentationStyle="fullScreen"
                supportedOrientations={["portrait", "landscape-left", "landscape-right"]}
                onRequestClose={toggleFullscreen}>
                <View style={styles.fullRoot}>
                    {source ? (
                        <Video
                            ref={fullVideoRef}
                            source={{ uri: source.uri, headers: source.headers }}
                            style={StyleSheet.absoluteFill}
                            resizeMode="contain"
                            paused={paused || !source}
                            controls={false}
                            playInBackground={false}
                            progressUpdateInterval={250}
                            onLoad={(e: any) => {
                                setState("playing");
                                setDuration(Number(e?.duration ?? 0));
                                if (resumeRef.current > 0) {
                                    fullVideoRef.current?.seek(
                                        resumeRef.current,
                                    );
                                }
                            }}
                            onProgress={(e: any) => {
                                if (dragging) return;
                                setCurrent(Number(e?.currentTime ?? 0));
                            }}
                            onEnd={() => {
                                setPaused(true);
                                setCurrent(total);
                            }}
                            onError={(e: any) => {
                                setFailed(
                                    String(
                                        e?.error?.localizedDescription ??
                                            t("mv.error"),
                                    ),
                                );
                                setState("error");
                            }}
                        />
                    ) : null}

                    {/* 顶部：返回 + 标题（不遮画面中央） */}
                    <View style={[styles.fullTop, { top: insets.top + rpx(10) }]}>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("common.back")}
                            hitSlop={12}
                            onPress={() => navigation.goBack()}
                            style={styles.backBtn}>
                            <Icon name="arrow-left" size={rpx(36)} color="#FFFFFF" />
                        </Pressable>
                        <ThemeText numberOfLines={1} style={styles.fullTitle}>
                            {mvItem.title}
                        </ThemeText>
                    </View>

                    <View
                        style={[
                            styles.fullBar,
                            { paddingBottom: insets.bottom + rpx(12) },
                        ]}>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t("musicBar.playPause")}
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
                                const w = barWidthRef.current;
                                if (!w || !total) return;
                                const ratio = Math.max(
                                    0,
                                    Math.min(1, e.nativeEvent.locationX / w),
                                );
                                const target = ratio * total;
                                setCurrent(target);
                                fullVideoRef.current?.seek(target);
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
                            accessibilityRole="button"
                            accessibilityLabel={t("mv.exitFullscreen")}
                            hitSlop={10}
                            onPress={toggleFullscreen}
                            style={styles.ctrlBtn}>
                            <FullscreenGlyph size={rpx(34)} active />
                        </Pressable>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        root: { flex: 1, backgroundColor: "#0E0B09" },
        videoFill: {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
        },
        videoTablet: { position: "absolute", top: 0, alignSelf: "center" },
        /** 全屏时藏顶栏（保留占位不影响手势，靠 pointerEvents 关掉触摸） */
        hidden: { opacity: 0 },
        fullRoot: { flex: 1, backgroundColor: "#000" },
        fullTop: {
            position: "absolute",
            left: 0,
            right: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: rpx(12),
            paddingHorizontal: rpx(16),
        },
        fullTitle: { flex: 1, color: "#FFFFFF", fontSize: rpx(28) },
        fullBar: {
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            flexDirection: "row",
            alignItems: "center",
            gap: rpx(10),
            paddingHorizontal: rpx(20),
            paddingTop: rpx(10),
            backgroundColor: "rgba(0,0,0,0.45)",
        },
        topScrim: {
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: rpx(220),
            backgroundColor: "rgba(0,0,0,0.42)",
        },
        topBar: {
            position: "absolute",
            left: rpx(20),
            right: rpx(20),
            flexDirection: "row",
            alignItems: "center",
        },
        backBtn: {
            width: rpx(72),
            height: rpx(72),
            alignItems: "center",
            justifyContent: "center",
        },
        topTitle: { flex: 1, marginLeft: rpx(8) },
        topTitleText: {
            color: "#FFFFFF",
            fontSize: rpx(28),
            fontWeight: "600",
        },
        topArtistText: {
            marginTop: rpx(4),
            color: "rgba(255,255,255,0.72)",
            fontSize: rpx(22),
        },
        bottomScrim: {
            position: "absolute",
            left: 0,
            right: 0,
            height: rpx(170),
            backgroundColor: "rgba(0,0,0,0.38)",
        },
        controlBar: {
            position: "absolute",
            left: 0,
            right: 0,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(10),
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
            marginHorizontal: rpx(10),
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
        sheet: {
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            borderTopLeftRadius: rpx(36),
            borderTopRightRadius: rpx(36),
            borderTopWidth: StyleSheet.hairlineWidth,
        },
        sheetGrab: {
            alignItems: "center",
            justifyContent: "center",
            height: rpx(40),
        },
        sheetGrabBar: {
            width: rpx(72),
            height: rpx(6),
            borderRadius: rpx(3),
            opacity: 0.5,
        },
        sheetContent: { paddingHorizontal: rpx(24), paddingBottom: rpx(24) },
        desc: {
            fontSize: rpx(22),
            lineHeight: rpx(32),
        },
        relatedTitle: {
            marginTop: rpx(16),
            marginBottom: rpx(8),
            fontSize: rpx(24),
        },
        relatedRow: { gap: rpx(12), paddingBottom: rpx(8) },
        relatedChip: {
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(10),
            borderRadius: rpx(24),
            borderWidth: StyleSheet.hairlineWidth,
            maxWidth: rpx(360),
        },
        relatedText: { fontSize: rpx(22) },
        commentsTitle: {
            marginTop: rpx(16),
            marginBottom: rpx(8),
            fontSize: rpx(24),
        },
        emptyText: {
            fontSize: rpx(22),
            textAlign: "center",
            paddingVertical: rpx(32),
        },
    }),
);
