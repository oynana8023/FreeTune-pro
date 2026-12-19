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
import Icon from '@ft/base/icon';
import ListEmpty from '@ft/base/listEmpty';
import ListFooter from '@ft/base/listFooter';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import { listMusicMVs, resolveMvPlayUrl } from '@ft/core/mv';
import useOrientation, { useWindowSize } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import Comment from '@ft/pages/musicComments/comment';
import useComments from '@ft/pages/musicComments/useComments';
import { ROUTE_PATH, useNavigate, useParams } from '@ft/router';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { immersive, useConceptPalette } from '@ft/tokens/conceptTokens';
import { errorLog } from '@ft/utils/log';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { useNavigation } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import {
    ActivityIndicator,
    BackHandler,
    GestureResponderEvent,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import Video, { type VideoRef } from 'react-native-video';

import {
    setImmersiveSystemBars,
    setScreenOrientation,
    setScreenBrightness,
} from '@/native/system';

type PlayState = 'loading' | 'playing' | 'error';

/** 时间格式化：mm:ss（超过一小时才带小时） */
function fmt(seconds: number): string {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n: number) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** 全屏 / 退出全屏图标（四角括线，与项目线性图标风格一致） */
function FullscreenGlyph({ size, active }: { size: number; active: boolean }) {
    const s = size;
    const stroke = immersive.text;
    const w = Math.max(2, s / 12);
    const arm = s * 0.34;
    if (active) {
        // 向内收的四角
        return (
            <Svg width={s} height={s} viewBox={`0 0 ${s} ${s}`}>
                <Path
                    d={`M0 ${arm} L${arm} ${arm} L${arm} 0 M${s - arm} 0 L${
                        s - arm
                    } ${arm} L${s} ${arm} M0 ${s - arm} L${arm} ${
                        s - arm
                    } L${arm} ${s} M${s - arm} ${s} L${s - arm} ${
                        s - arm
                    } L${s} ${s - arm}`}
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
                d={`M0 ${arm} L0 0 L${arm} 0 M${
                    s - arm
                } 0 L${s} 0 L${s} ${arm} M0 ${s - arm} L0 ${s} L${arm} ${s} M${
                    s - arm
                } ${s} L${s} ${s} L${s} ${s - arm}`}
                stroke={stroke}
                strokeWidth={w}
                fill="none"
            />
        </Svg>
    );
}

interface VideoProgressEvent {
    currentTime?: number;
}

interface VideoLoadEvent {
    duration?: number;
    naturalSize?: { width?: number; height?: number };
}

interface VideoErrorEvent {
    error?: { localizedDescription?: string };
}

export default function MvDetail() {
    const { mvItem, musicItem } = useParams<'mv-detail'>();
    const navigate = useNavigate();
    const navigation = useNavigation();
    const { t } = useI18N();
    const palette = useConceptPalette();
    const orientation = useOrientation();
    const { width, height } = useWindowSize();
    const videoRef = useRef<VideoRef>(null);
    /** 沉浸式下 insets 仍给顶部留一点呼吸，避免标题贴边 */
    const insets = useSafeAreaInsets();

    const [source, setSource] = useState<{
        uri: string;
        headers?: Record<string, string>;
    } | null>(null);
    const [state, setState] = useState<PlayState>('loading');
    const [related, setRelated] = useState<IMv.IMvItem[]>([]);
    /** MV 换源：auto=按本曲音源优先，其余=只看指定音源的 MV */
    const [mvSource, setMvSource] = useState<'auto' | 'kugou-lite' | 'netease'>(
        'auto',
    );
    const [mvSourceBusy, setMvSourceBusy] = useState(false);
    const [paused, setPaused] = useState(false);
    const [failed, setFailed] = useState('');
    /** 全屏键：锁横屏（画面本身已整屏铺满，这里只管方向） */
    const [full, setFull] = useState(false);
    const [current, setCurrent] = useState(0);
    const [duration, setDuration] = useState(0);
    /** 视频原始宽高比（onLoad 回带）：竖屏按它定画面盒高度，不留多余黑边 */
    const [videoAspect, setVideoAspect] = useState(0);
    /** 拖动进度条时用本地值，避免被 onProgress 抢回去 */
    const [dragging, setDragging] = useState(false);
    const [dragValue, setDragValue] = useState(0);
    const barWidthRef = useRef(0);

    /** 控制条显隐：进页面先显示，4 秒无操作淡出；点画面中间可手动切 */
    const [controlsVisible, setControlsVisible] = useState(true);
    /** 倍速：不记忆，每次进页面都从 1.0 开始 */
    const [rate, setRate] = useState(1);
    const [speedMenuOpen, setSpeedMenuOpen] = useState(false);
    const [volume, setVolume] = useState(1);
    /** 亮度：null = 还没调过（不动系统，避免一进页面就压暗） */
    const [brightness, setBrightness] = useState<number | null>(null);
    const [hud, setHud] = useState<string | null>(null);

    const isLandscape = orientation === 'horizontal';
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
        commentTarget ?? ({ id: '', platform: '' } as IMusic.IMusicItem),
    );

    /** 现取播放地址：任何重试都重新走一次签名 */
    const loadSource = useCallback(async () => {
        if (!mvItem) {
            return;
        }
        setState('loading');
        setFailed('');
        try {
            const res = await resolveMvPlayUrl(mvItem);
            setSource({ uri: res.url, headers: res.headers });
            setState('playing');
        } catch (e: unknown) {
            const msg = (e as Error | undefined)?.message ?? String(e);
            setFailed(msg);
            setState('error');
            errorLog('MV 取链失败', msg);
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
        listMusicMVs(anchor, 1, mvSource)
            .then(list => {
                if (!alive) return;
                setRelated(
                    list.filter(item => item.id !== mvItem.id).slice(0, 4),
                );
            })
            .catch(() => {
                // 相关推荐失败不影响主播放，静默保留空列表
            });
        return () => {
            alive = false;
        };
    }, [mvItem, musicItem, mvSource]);

    /** 进页面就沉浸式：整屏布满手机，状态栏/导航栏都不占位置 */
    useEffect(() => {
        try {
            setImmersiveSystemBars(true);
        } catch {
            // 原生桥不可用时只做布局，不影响播放
        }
        return () => {
            try {
                setImmersiveSystemBars(false);
                setScreenOrientation('auto');
            } catch {
                // ignore
            }
        };
    }, []);

    /**
     * 全屏键：MV 页本身已占满整个窗口（DesktopShell 对 MV 路由隐藏侧栏），
     * 所以全屏 = 锁横屏 + 藏顶栏 / 评论抽屉，画面自然铺满整块屏幕
     */
    const toggleFullscreen = useCallback(() => {
        const next = !full;
        if (next) {
            prevSheet.current = sheetOpen;
        }
        setFull(next);
        setSheetOpen(next ? false : prevSheet.current);
        try {
            setScreenOrientation(next ? 'landscape' : 'auto');
            setImmersiveSystemBars(true);
        } catch {
            // ignore
        }
        setControlsVisible(true);
    }, [full, sheetOpen]);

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

    /** 竖屏画面盒高度：按视频原始比例，最多占屏高 72%（下方留给评论） */
    const portraitStageH = useMemo(() => {
        if (isLandscape) {
            return 0;
        }
        const ratio = videoAspect > 0 ? videoAspect : 16 / 9;
        return Math.min(Math.round(width / ratio), Math.round(height * 0.72));
    }, [isLandscape, videoAspect, width, height]);

    /** 抽屉高度：横屏约半屏；竖屏紧接画面盒下沿，把剩余高度全给评论 */
    const sheetHeight = useMemo(() => {
        if (!sheetOpen) return 0;
        if (isLandscape) {
            return Math.round(height * (isTablet ? 0.42 : 0.52));
        }
        const rest = height - portraitStageH;
        return rest > 240 ? rest : Math.round(height * 0.46);
    }, [sheetOpen, isLandscape, isTablet, height, portraitStageH]);

    /** 控制条贴着画面下沿：竖屏在画面盒底 / 评论上沿，横屏在抽屉上沿 */
    const barBottom = useMemo(() => {
        if (isLandscape) {
            return (
                (sheetOpen && !full ? sheetHeight : 0) + insets.bottom + rpx(10)
            );
        }
        return (
            (sheetOpen ? sheetHeight : Math.max(0, height - portraitStageH)) +
            rpx(10)
        );
    }, [
        isLandscape,
        sheetOpen,
        full,
        sheetHeight,
        insets.bottom,
        height,
        portraitStageH,
    ]);

    // —— 控制条显隐 / 手势 / 倍速 ——

    const controlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const rateBeforeHold = useRef(1);
    /** 全屏前的抽屉状态：退出全屏要还原 */
    const prevSheet = useRef(sheetOpen);
    const gesture = useRef({
        zone: 'mid' as 'left' | 'mid' | 'right',
        startY: 0,
        startVolume: 1,
        startBrightness: 0.5,
        moved: false,
        hold: false,
        startedAt: 0,
    });

    const clearControlsTimer = useCallback(() => {
        if (controlsTimer.current) {
            clearTimeout(controlsTimer.current);
            controlsTimer.current = null;
        }
    }, []);

    const flashHud = useCallback((text: string) => {
        setHud(text);
        if (hudTimer.current) {
            clearTimeout(hudTimer.current);
        }
        hudTimer.current = setTimeout(() => setHud(null), 900);
    }, []);

    /** 4 秒无操作自动清屏；暂停 / 加载失败 / 倍速菜单打开时不隐藏 */
    const scheduleHide = useCallback(() => {
        clearControlsTimer();
        if (state !== 'playing' || paused || speedMenuOpen) {
            return;
        }
        controlsTimer.current = setTimeout(() => {
            setControlsVisible(false);
            setSpeedMenuOpen(false);
        }, 4000);
    }, [state, paused, speedMenuOpen, clearControlsTimer]);

    useEffect(() => {
        scheduleHide();
        return clearControlsTimer;
    }, [scheduleHide, clearControlsTimer]);

    const revealControls = useCallback(() => {
        setControlsVisible(true);
        scheduleHide();
    }, [scheduleHide]);

    const toggleControls = useCallback(() => {
        setControlsVisible(prev => {
            if (prev) {
                clearControlsTimer();
                return false;
            }
            scheduleHide();
            return true;
        });
    }, [clearControlsTimer, scheduleHide]);

    // 亮度只改本窗口，退出页面必须还原系统
    useEffect(() => {
        if (brightness === null) {
            return;
        }
        try {
            setScreenBrightness(brightness);
        } catch {
            // 原生桥不可用时忽略
        }
    }, [brightness]);
    useEffect(
        () => () => {
            try {
                setScreenBrightness(-1);
            } catch {
                // ignore
            }
            if (controlsTimer.current) clearTimeout(controlsTimer.current);
            if (hudTimer.current) clearTimeout(hudTimer.current);
            if (holdTimer.current) clearTimeout(holdTimer.current);
        },
        [],
    );

    /** 手势层：左 40% 上下滑=音量，右 40%=亮度，中间 20% 只做点按开关；边缘按住 320ms 进 2 倍速 */
    const onGestureGrant = (e: GestureResponderEvent) => {
        const { locationX, locationY } = e.nativeEvent;
        const zone =
            locationX < width * 0.4
                ? 'left'
                : locationX > width * 0.6
                ? 'right'
                : 'mid';
        gesture.current = {
            zone,
            startY: locationY,
            startVolume: volume,
            startBrightness: brightness ?? 0.5,
            moved: false,
            hold: false,
            startedAt: Date.now(),
        };
        clearControlsTimer();
        if (holdTimer.current) {
            clearTimeout(holdTimer.current);
            holdTimer.current = null;
        }
        if (zone !== 'mid') {
            holdTimer.current = setTimeout(() => {
                const g = gesture.current;
                if (!g.moved && !g.hold) {
                    g.hold = true;
                    rateBeforeHold.current = rate;
                    setRate(2);
                    flashHud(t('mv.hudSpeed', { n: '2' }));
                }
            }, 320);
        }
    };

    const onGestureMove = (e: GestureResponderEvent) => {
        const g = gesture.current;
        const dy = e.nativeEvent.locationY - g.startY;
        if (Math.abs(dy) > 10) {
            g.moved = true;
            if (holdTimer.current) {
                clearTimeout(holdTimer.current);
                holdTimer.current = null;
            }
        }
        if (g.hold) {
            return;
        }
        const span = Math.max(1, height * 0.55);
        if (g.zone === 'left') {
            const next = Math.max(0, Math.min(1, g.startVolume - dy / span));
            setVolume(next);
            flashHud(t('mv.hudVolume', { n: String(Math.round(next * 100)) }));
        } else if (g.zone === 'right') {
            const next = Math.max(
                0.01,
                Math.min(1, g.startBrightness - dy / span),
            );
            setBrightness(next);
            flashHud(
                t('mv.hudBrightness', { n: String(Math.round(next * 100)) }),
            );
        }
    };

    const onGestureRelease = () => {
        const g = gesture.current;
        if (holdTimer.current) {
            clearTimeout(holdTimer.current);
            holdTimer.current = null;
        }
        if (g.hold) {
            g.hold = false;
            setRate(rateBeforeHold.current || 1);
            revealControls();
            return;
        }
        const elapsed = Date.now() - g.startedAt;
        if (g.zone === 'mid' && !g.moved && elapsed < 500) {
            toggleControls();
        } else if (g.moved) {
            revealControls();
        }
        g.moved = false;
    };

    // 全屏是一级：返回只退全屏，不回上一路由
    useEffect(() => {
        const sub = BackHandler.addEventListener('hardwareBackPress', () => {
            if (full) {
                setFull(false);
                setSheetOpen(prevSheet.current);
                try {
                    setScreenOrientation('auto');
                } catch {
                    // ignore
                }
                return true;
            }
            return false;
        });
        return () => {
            sub.remove();
        };
    }, [full]);

    if (!mvItem) {
        return (
            <View style={styles.root}>
                <StatusBar hidden barStyle="light-content" />
                <View style={styles.centerMask}>
                    <ThemeText style={styles.maskText}>
                        {t('mv.notFound')}
                    </ThemeText>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.root}>
            <StatusBar hidden barStyle="light-content" />

            {/* 可视区：评论抽屉打开时画面只在上方区域内居中，不被抽屉压住 */}
            <View
                style={[
                    styles.videoStage,
                    isLandscape ? { bottom: 0 } : { height: portraitStageH },
                ]}
            >
                <Video
                    ref={videoRef}
                    source={
                        source
                            ? { uri: source.uri, headers: source.headers }
                            : undefined
                    }
                    style={styles.videoFill}
                    resizeMode="contain"
                    paused={paused || !source}
                    controls={false}
                    volume={volume}
                    rate={rate}
                    playInBackground={false}
                    progressUpdateInterval={250}
                    onProgress={(e: VideoProgressEvent) => {
                        if (dragging) return;
                        setCurrent(Number(e?.currentTime ?? 0));
                    }}
                    onLoad={(e: VideoLoadEvent) => {
                        setState('playing');
                        setDuration(Number(e?.duration ?? 0));
                        const ns = e?.naturalSize;
                        if (ns && ns.width && ns.height) {
                            setVideoAspect(ns.width / ns.height);
                        }
                    }}
                    onEnd={() => {
                        setPaused(true);
                        setCurrent(total);
                    }}
                    onError={(e: VideoErrorEvent) => {
                        const msg =
                            e?.error?.localizedDescription ?? t('mv.error');
                        setFailed(String(msg));
                        setState('error');
                    }}
                />

                {/* 手势层：不挡按钮（按钮在它之上渲染），只接视频区域的手势与点按 */}
                <View
                    style={StyleSheet.absoluteFill}
                    onStartShouldSetResponder={() => true}
                    onMoveShouldSetResponder={() => true}
                    onResponderGrant={onGestureGrant}
                    onResponderMove={onGestureMove}
                    onResponderRelease={onGestureRelease}
                    onResponderTerminate={onGestureRelease}
                />

                {hud ? (
                    <View style={styles.hud} pointerEvents="none">
                        <ThemeText style={styles.hudText}>{hud}</ThemeText>
                    </View>
                ) : null}
            </View>

            <View
                style={[
                    styles.topBar,
                    { top: insets.top + rpx(8) },
                    controlsVisible ? null : styles.hidden,
                ]}
                pointerEvents={controlsVisible ? 'auto' : 'none'}
            >
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('common.back')}
                    hitSlop={12}
                    onPress={() => navigation.goBack()}
                    style={styles.backBtn}
                >
                    <Icon
                        name="arrow-left"
                        size={rpx(36)}
                        color={immersive.text}
                    />
                </Pressable>
                <View style={styles.topTitle}>
                    <ThemeText numberOfLines={1} style={styles.topTitleText}>
                        {mvItem.title}
                    </ThemeText>
                    {mvItem.artist ? (
                        <ThemeText
                            numberOfLines={1}
                            style={styles.topArtistText}
                        >
                            {mvItem.artist}
                        </ThemeText>
                    ) : null}
                </View>
            </View>

            {/* 底部渐隐 + 控制条（跟随抽屉高度上移） */}
            {(state === 'playing' || state === 'loading') && source ? (
                <>
                    {controlsVisible && speedMenuOpen ? (
                        <View
                            style={[
                                styles.speedMenu,
                                { bottom: barBottom + rpx(70) },
                            ]}
                        >
                            {[0.5, 0.75, 1, 1.25, 1.5, 2].map(v => (
                                <Pressable
                                    hitSlop={8}
                                    key={v}
                                    accessibilityRole="button"
                                    accessibilityLabel={`${v}x`}
                                    onPress={() => {
                                        setRate(v);
                                        setSpeedMenuOpen(false);
                                        revealControls();
                                    }}
                                    style={[
                                        styles.speedItem,
                                        rate === v
                                            ? styles.speedItemActive
                                            : null,
                                    ]}
                                >
                                    <ThemeText style={styles.speedText}>
                                        {v}x
                                    </ThemeText>
                                </Pressable>
                            ))}
                        </View>
                    ) : null}
                    <View
                        style={[
                            styles.controlBar,
                            { bottom: barBottom },
                            controlsVisible ? null : styles.hidden,
                        ]}
                        pointerEvents={controlsVisible ? 'auto' : 'none'}
                    >
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t('musicBar.playPause')}
                            hitSlop={10}
                            onPress={() => setPaused(p => !p)}
                            style={styles.ctrlBtn}
                        >
                            <Icon
                                name={paused ? 'play' : 'pause'}
                                size={rpx(40)}
                                color={immersive.text}
                            />
                        </Pressable>
                        <ThemeText style={styles.timeText}>
                            {fmt(current)}
                        </ThemeText>
                        <Pressable
                            hitSlop={8}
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
                            }}
                        >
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
                                sheetOpen
                                    ? t('mv.hideComments')
                                    : t('mv.comments')
                            }
                            hitSlop={10}
                            onPress={() => setSheetOpen(v => !v)}
                            style={styles.ctrlBtn}
                        >
                            <Icon
                                name={
                                    sheetOpen
                                        ? 'minus'
                                        : 'chat-bubble-oval-left-ellipsis'
                                }
                                size={rpx(34)}
                                color={immersive.text}
                            />
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${rate}x`}
                            hitSlop={8}
                            onPress={() => {
                                setSpeedMenuOpen(v => !v);
                                revealControls();
                            }}
                            style={styles.ctrlBtn}
                        >
                            <ThemeText style={styles.rateText}>
                                {rate}x
                            </ThemeText>
                        </Pressable>
                        <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={t('mv.fullscreen')}
                            hitSlop={10}
                            onPress={toggleFullscreen}
                            style={styles.ctrlBtn}
                        >
                            <FullscreenGlyph size={rpx(34)} active={full} />
                        </Pressable>
                    </View>
                </>
            ) : null}

            {state === 'loading' ? (
                <View style={styles.centerMask}>
                    <ActivityIndicator color={palette.accent} />
                    <ThemeText style={styles.maskText}>
                        {t('mv.loading')}
                    </ThemeText>
                </View>
            ) : null}

            {state === 'error' ? (
                <View style={styles.centerMask}>
                    <ThemeText style={styles.maskText}>
                        {t('mv.error')}
                    </ThemeText>
                    <ThemeText style={styles.maskSub}>{failed}</ThemeText>
                    <Pressable
                        hitSlop={8}
                        accessibilityRole="button"
                        onPress={loadSource}
                        style={[
                            styles.retryBtn,
                            { borderColor: palette.accent },
                        ]}
                    >
                        <ThemeText style={{ color: palette.accent }}>
                            {t('mv.retry')}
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
                    ]}
                >
                    <Pressable
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t('mv.hideComments')}
                        onPress={() => setSheetOpen(false)}
                        style={styles.sheetGrab}
                    >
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
                            `${item.nickName ?? 'c'}-${index}`
                        }
                        renderItem={({ item }) => <Comment comment={item} />}
                        ListHeaderComponent={
                            <>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    style={styles.mvSourceScroll}
                                    contentContainerStyle={styles.mvSourceRow}
                                >
                                    {(
                                        [
                                            ['auto', '自动'],
                                            ['kugou-lite', '酷狗 MV'],
                                            ['netease', '网易云 MV'],
                                        ] as const
                                    ).map(([platform, label]) => {
                                        const active = mvSource === platform;
                                        return (
                                            <Pressable
                                                hitSlop={8}
                                                key={platform}
                                                disabled={mvSourceBusy}
                                                onPress={() => {
                                                    setMvSource(platform);
                                                    // 切到指定源时，如果当前 MV 不是该源，直接跳到该源的第一条
                                                    if (
                                                        platform !== 'auto' &&
                                                        (mvItem as any)
                                                            .pluginPlatform !==
                                                            platform
                                                    ) {
                                                        const anchor =
                                                            mvItem.musicItem ??
                                                            musicItem;
                                                        if (!anchor) return;
                                                        setMvSourceBusy(true);
                                                        listMusicMVs(
                                                            anchor,
                                                            1,
                                                            platform,
                                                        )
                                                            .then(list => {
                                                                const hit =
                                                                    list.find(
                                                                        item =>
                                                                            item.id !==
                                                                            mvItem.id,
                                                                    );
                                                                if (hit) {
                                                                    navigate(
                                                                        ROUTE_PATH.MV_DETAIL,
                                                                        {
                                                                            mvItem: hit,
                                                                            musicItem:
                                                                                hit.musicItem,
                                                                        },
                                                                    );
                                                                }
                                                            })
                                                            .catch(() => {
                                                                // 指定源无可用 MV：留在当前 MV
                                                            })
                                                            .finally(() =>
                                                                setMvSourceBusy(
                                                                    false,
                                                                ),
                                                            );
                                                    }
                                                }}
                                                style={[
                                                    styles.mvSourceChip,
                                                    {
                                                        borderColor: active
                                                            ? palette.accent
                                                            : palette.divider,
                                                        backgroundColor: active
                                                            ? palette.accent
                                                            : 'transparent',
                                                    },
                                                ]}
                                            >
                                                <ThemeText
                                                    style={[
                                                        styles.mvSourceChipText,
                                                        {
                                                            color: active
                                                                ? palette.onAccent
                                                                : palette.textSecondary,
                                                        },
                                                    ]}
                                                >
                                                    {label}
                                                </ThemeText>
                                            </Pressable>
                                        );
                                    })}
                                </ScrollView>
                                {mvItem.desc ? (
                                    <ThemeText
                                        style={[
                                            styles.desc,
                                            { color: palette.textSecondary },
                                        ]}
                                    >
                                        {mvItem.desc}
                                    </ThemeText>
                                ) : null}
                                {related.length ? (
                                    <>
                                        <ThemeText
                                            style={[
                                                styles.relatedTitle,
                                                { color: palette.text },
                                            ]}
                                        >
                                            {t('mv.otherVersions')}
                                        </ThemeText>
                                        <ScrollView
                                            horizontal
                                            showsHorizontalScrollIndicator={
                                                false
                                            }
                                            contentContainerStyle={
                                                styles.relatedRow
                                            }
                                        >
                                            {related.map(item => (
                                                <Pressable
                                                    hitSlop={8}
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
                                                    ]}
                                                >
                                                    <ThemeText
                                                        numberOfLines={1}
                                                        style={[
                                                            styles.relatedText,
                                                            {
                                                                color: palette.textSecondary,
                                                            },
                                                        ]}
                                                    >
                                                        {item.title}
                                                    </ThemeText>
                                                </Pressable>
                                            ))}
                                        </ScrollView>
                                    </>
                                ) : null}
                                <ThemeText
                                    style={[
                                        styles.commentsTitle,
                                        { color: palette.text },
                                    ]}
                                >
                                    {t('mv.comments')}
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
                                <ThemeText
                                    style={[
                                        styles.emptyText,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {t('mv.commentsUnsupported')}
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
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        root: { flex: 1, backgroundColor: immersive.bg },
        videoStage: {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
        },
        videoFill: {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
        },
        videoTablet: { position: 'absolute', top: 0, alignSelf: 'center' },
        /** 全屏时藏顶栏（保留占位不影响手势，靠 pointerEvents 关掉触摸） */
        hidden: { opacity: 0 },
        topBar: {
            position: 'absolute',
            left: rpx(20),
            right: rpx(20),
            flexDirection: 'row',
            alignItems: 'center',
        },
        backBtn: {
            width: rpx(72),
            height: rpx(72),
            alignItems: 'center',
            justifyContent: 'center',
        },
        topTitle: { flex: 1, marginLeft: rpx(8) },
        topTitleText: {
            color: immersive.text,
            fontSize: rpx(28),
            fontWeight: '600',
            textShadowColor: immersive.shadow,
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: 3,
        },
        topArtistText: {
            marginTop: rpx(4),
            color: immersive.textSecondary,
            fontSize: rpx(22),
            textShadowColor: immersive.shadow,
            textShadowOffset: { width: 0, height: 1 },
            textShadowRadius: 3,
        },
        controlBar: {
            position: 'absolute',
            left: 0,
            right: 0,
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(10),
        },
        ctrlBtn: {
            width: rpx(64),
            height: rpx(64),
            alignItems: 'center',
            justifyContent: 'center',
        },
        timeText: { color: immersive.text, fontSize: rpx(20), opacity: 0.85 },
        rateText: {
            color: immersive.text,
            fontSize: rpx(22),
            fontWeight: '600',
        },
        speedMenu: {
            position: 'absolute',
            left: rpx(20),
            right: rpx(20),
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
        },
        speedItem: {
            paddingHorizontal: rpx(18),
            paddingVertical: rpx(10),
            marginHorizontal: rpx(4),
            borderRadius: rpx(12),
            backgroundColor: immersive.scrimSoft,
        },
        speedItemActive: { backgroundColor: immersive.track },
        speedText: { color: immersive.text, fontSize: rpx(22) },
        hud: {
            position: 'absolute',
            alignSelf: 'center',
            top: '42%',
            paddingHorizontal: rpx(24),
            paddingVertical: rpx(10),
            borderRadius: rpx(12),
            backgroundColor: immersive.scrim,
        },
        hudText: { color: immersive.text, fontSize: rpx(24) },
        barHit: {
            flex: 1,
            height: rpx(48),
            justifyContent: 'center',
            marginHorizontal: rpx(10),
        },
        barTrack: {
            height: rpx(6),
            borderRadius: rpx(3),
            backgroundColor: immersive.track,
            justifyContent: 'center',
        },
        barFill: {
            height: rpx(6),
            borderRadius: rpx(3),
            backgroundColor: immersive.text,
        },
        barDot: {
            position: 'absolute',
            top: -rpx(5),
            width: rpx(16),
            height: rpx(16),
            borderRadius: rpx(8),
            marginLeft: -rpx(8),
            backgroundColor: immersive.text,
        },
        centerMask: {
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            alignItems: 'center',
            justifyContent: 'center',
        },
        maskText: { color: immersive.text, marginTop: rpx(16) },
        maskSub: {
            color: immersive.maskSub,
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
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            borderTopLeftRadius: rpx(36),
            borderTopRightRadius: rpx(36),
            borderTopWidth: StyleSheet.hairlineWidth,
        },
        sheetGrab: {
            alignItems: 'center',
            justifyContent: 'center',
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
        mvSourceScroll: {
            flexGrow: 0,
            height: rpx(64),
            marginBottom: rpx(8),
        },
        mvSourceRow: { gap: rpx(12), alignItems: 'center' },
        mvSourceChip: {
            height: rpx(48),
            justifyContent: 'center',
            paddingHorizontal: rpx(20),
            borderRadius: rpx(999),
            borderWidth: StyleSheet.hairlineWidth,
        },
        mvSourceChipText: {
            fontSize: rpx(22),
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
            textAlign: 'center',
            paddingVertical: rpx(32),
        },
    }),
);
