import Text from "@ft/base/appText";
import Icon from "@ft/base/icon";
import LinearGradient from "@ft/base/linearGradient";
import Skeleton from "@ft/base/skeleton";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { useDiscoverDataVersion } from "@ft/utils/discoverPrefetch";
import { errorLog } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import {
    ensureBannerSongs,
    getBannerSongsSync,
} from "@ft/utils/surpriseSongs";
import { useTheme } from "@react-navigation/native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { ILanguageData } from "@ft/types/core/i18n";


/**
 * 首页 Banner（暖阳主题 · 随时间变化的天空 · 歌曲推荐版）
 *
 * 天空场景按一天 24 小时动态切换：
 *   清晨日出 → 上午晴朗 → 中午当空 → 午后暖阳 → 黄昏落日 → 夜晚星月。
 * 每 60 秒重新判定一次时段，App 常开也会随时间推移自动切换。
 * 左侧品牌文案 + 右侧玻璃质感「歌曲推荐」小卡（随机榜单前三首）。
 * 点击整张卡进入「每日惊喜」页。
 */

interface IProps {
    refreshToken?: number;
    onRefreshDone?: () => void;
}

interface TimeScene {
    key: string;
    /** 天空渐变（远天 → 霞光 → 暖光 → 近地） */
    sky: [string, string, string, string];
    /** 太阳/月亮颜色 */
    orb: string;
    /** 光晕颜色 */
    glow: string;
    /** 天体位置：orbTop 为 rpx，orbLeft 为百分比(0-100) */
    orbTop: number;
    orbLeft: number;
    orbSize: number;
    /** 是否星夜（显示星星、天体呈月亮） */
    night: boolean;
    hillBack: string;
    hillFront: string;
    /** 随时段变化的副标题 */
    subtitleKey: keyof ILanguageData;
}

// 时段场景表（覆盖 0-23 点）
const SCENES: Record<string, TimeScene> = {
    dawn: {
        key: "dawn",
        sky: ["#8FB8C9", "#F3BFA4", "#F8D5AE", "#FCE9D2"],
        orb: "rgba(255,238,205,0.95)",
        glow: "rgba(255,220,170,0.35)",
        orbTop: 92,
        orbLeft: 76,
        orbSize: 84,
        night: false,
        hillBack: "rgba(214,150,128,0.5)",
        hillFront: "rgba(176,116,104,0.55)",
        subtitleKey: "banner.subtitle.dawn",
    },
    morning: {
        key: "morning",
        sky: ["#8FC7E8", "#BBDCEC", "#EFDBBB", "#FBECD6"],
        orb: "rgba(255,248,224,0.96)",
        glow: "rgba(255,236,180,0.32)",
        orbTop: 54,
        orbLeft: 78,
        orbSize: 88,
        night: false,
        hillBack: "rgba(170,190,180,0.45)",
        hillFront: "rgba(140,166,158,0.5)",
        subtitleKey: "banner.subtitle.morning",
    },
    noon: {
        key: "noon",
        sky: ["#63A9E6", "#93C5EC", "#C6E3F4", "#ECF6FB"],
        orb: "rgba(255,252,235,0.98)",
        glow: "rgba(255,246,200,0.38)",
        orbTop: 30,
        orbLeft: 80,
        orbSize: 92,
        night: false,
        hillBack: "rgba(150,186,178,0.45)",
        hillFront: "rgba(118,160,152,0.5)",
        subtitleKey: "banner.subtitle.noon",
    },
    afternoon: {
        key: "afternoon",
        sky: ["#7FB8DE", "#E6C89E", "#F1D4A9", "#FBE7C9"],
        orb: "rgba(255,244,214,0.96)",
        glow: "rgba(255,224,168,0.34)",
        orbTop: 62,
        orbLeft: 77,
        orbSize: 88,
        night: false,
        hillBack: "rgba(198,158,132,0.5)",
        hillFront: "rgba(166,124,104,0.55)",
        subtitleKey: "banner.subtitle.afternoon",
    },
    dusk: {
        key: "dusk",
        sky: ["#7FB4C7", "#EFA989", "#F6C9A0", "#FBE3C6"],
        orb: "rgba(255,240,214,0.92)",
        glow: "rgba(255,206,150,0.32)",
        orbTop: 88,
        orbLeft: 75,
        orbSize: 92,
        night: false,
        hillBack: "rgba(214,138,120,0.55)",
        hillFront: "rgba(178,104,92,0.6)",
        subtitleKey: "banner.subtitle.dusk",
    },
    night: {
        key: "night",
        sky: ["#262946", "#443A60", "#6E5270", "#A8746C"],
        orb: "rgba(255,250,232,0.95)",
        glow: "rgba(255,246,214,0.22)",
        orbTop: 40,
        orbLeft: 79,
        orbSize: 76,
        night: true,
        hillBack: "rgba(74,66,94,0.66)",
        hillFront: "rgba(52,46,68,0.72)",
        subtitleKey: "banner.subtitle.night",
    },
};

/** 根据小时返回时段 key */
function sceneKeyForHour(hour: number): string {
    if (hour >= 5 && hour < 8) return "dawn";
    if (hour >= 8 && hour < 11) return "morning";
    if (hour >= 11 && hour < 14) return "noon";
    if (hour >= 14 && hour < 17) return "afternoon";
    if (hour >= 17 && hour < 20) return "dusk";
    return "night"; // 20:00 - 次日 5:00
}

export default function Banner({ refreshToken = 0, onRefreshDone }: IProps) {
    const { t } = useI18N();
    // 固定回调引用，避免刷新 effect 因父组件重渲染产生陈旧闭包
    const onRefreshDoneRef = useRef(onRefreshDone);
    onRefreshDoneRef.current = onRefreshDone;
    const navigate = useNavigate();
    const [sceneKey, setSceneKey] = useState(() =>
        sceneKeyForHour(new Date().getHours()),
    );
    // noUncheckedIndexedAccess 下索引结果是 optional，时段表必有 night 兜底
    const scene = SCENES[sceneKey] ?? SCENES.night!;
    const { dark } = useTheme();

    // 每 60 秒重新判定时段：App 常开也会随时间推移自动切换天空
    useEffect(() => {
        const check = () => setSceneKey(sceneKeyForHour(new Date().getHours()));
        const timer = setInterval(check, 60 * 1000);
        return () => clearInterval(timer);
    }, []);

    // 首屏直接读持久化缓存，秒出；无缓存时再后台拉取
    const [songs, setSongs] = useState<IMusic.IMusicItem[] | null>(
        () => getBannerSongsSync(5),
    );
    const dataVersion = useDiscoverDataVersion();

    useEffect(() => {
        if (dataVersion > 0) {
            const latest = getBannerSongsSync(5);
            if (latest?.length) setSongs(latest);
        }
    }, [dataVersion]);

    useEffect(() => {
        let alive = true;
        const notify = refreshToken > 0;
        ensureBannerSongs(5)
            .then(list => {
                if (alive && list.length) setSongs(list);
            })
            .catch(e => errorLog("Banner 推荐歌曲加载失败", e))
            .finally(() => {
                if (alive && notify) onRefreshDoneRef.current?.();
            });
        return () => {
            alive = false;
        };
    }, [refreshToken]);

    // 星夜的星星位置（固定伪随机，避免每次渲染跳动）
    const stars = useMemo(
        () => [
            { l: 12, t: 26, s: 3 },
            { l: 26, t: 18, s: 4 },
            { l: 40, t: 44, s: 2 },
            { l: 58, t: 22, s: 3 },
            { l: 68, t: 58, s: 2 },
            { l: 18, t: 70, s: 2 },
            { l: 48, t: 76, s: 3 },
        ],
        [],
    );

    return (
        <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("banner.a11y")}
            onPress={() => navigate(ROUTE_PATH.SURPRISE_SONGS)}
            style={({ pressed }) => [
                styles.wrapper,
                { opacity: pressed ? 0.9 : 1 },
            ]}>
            <LinearGradient
                colors={scene.sky}
                locations={[0, 0.42, 0.74, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.15, y: 1 }}
                style={styles.banner}>
                {/* 星夜：星星 */}
                {scene.night
                    ? stars.map((star, i) => (
                        <View
                            key={`star-${i}`}
                            style={[
                                styles.star,
                                {
                                    left: `${star.l}%`,
                                    top: rpx(star.t),
                                    width: rpx(star.s),
                                    height: rpx(star.s),
                                    borderRadius: rpx(star.s),
                                },
                            ]}
                        />
                    ))
                    : null}

                {/* 太阳 / 月亮光晕 */}
                <View
                    style={[
                        styles.orbGlow,
                        {
                            top: rpx(scene.orbTop - 14),
                            left: `${scene.orbLeft}%`,
                            width: rpx(scene.orbSize + 28),
                            height: rpx(scene.orbSize + 28),
                            borderRadius: rpx((scene.orbSize + 28) / 2),
                            backgroundColor: scene.glow,
                            marginLeft: -rpx((scene.orbSize + 28) / 2),
                        },
                    ]}
                />
                {/* 太阳 / 月亮本体 */}
                <View
                    style={[
                        styles.orb,
                        {
                            top: rpx(scene.orbTop),
                            left: rpx(scene.orbLeft),
                            width: rpx(scene.orbSize),
                            height: rpx(scene.orbSize),
                            borderRadius: rpx(scene.orbSize / 2),
                            backgroundColor: scene.orb,
                            marginLeft: -rpx(scene.orbSize / 2),
                        },
                    ]}
                />

                {/* 远山剪影（两层，随时间变色） */}
                <View
                    style={[styles.hill, styles.hillBack, { backgroundColor: scene.hillBack }]}
                />
                <View
                    style={[styles.hill, styles.hillFront, { backgroundColor: scene.hillFront }]}
                />

                {/* 深色主题下压暗天空，避免首页顶部整块高亮刺眼；
                    只罩背景层，文案保持原色 */}
                {dark ? <View pointerEvents="none" style={styles.darkScrim} /> : null}

                <View style={styles.copyRow}>
                    <View style={styles.copy}>
                        {/* 主标题 + 高亮短语，去掉旧的小标签，排版更简洁年轻 */}
                        <Text style={styles.title}>{t("banner.title")}</Text>
                        <Text style={styles.sub}>{t(scene.subtitleKey)}</Text>
                        <View style={styles.cta}>
                            <Text style={styles.ctaText}>{t("banner.cta")}</Text>
                            <Icon
                                name="play"
                                size={rpx(22)}
                                color="#C75F38"
                            />
                        </View>
                    </View>

                    {/* 右侧：随机抽取的歌，小悬浮胶囊直接飘在天空上，
                        不套卡片、不加边框、不用标签、不用序号（它不是排行榜） */}
                    <View style={styles.songPanel}>
                        {songs === null ? (
                            // 挑歌中：三条胶囊骨架，尺寸与真实胶囊一致，出内容时不跳动。
                            // 骨架本身无文本，用 progressbar 角色把状态读给读屏用户。
                            <View
                                accessibilityRole="progressbar"
                                accessibilityLabel={t("banner.picking")}
                                style={styles.skeletonGroup}>
                                {[0, 1, 2].map(i => (
                                    <View key={i} style={styles.pill}>
                                        <Skeleton
                                            height={rpx(30)}
                                            radius={rpx(999)}
                                            color="rgba(255,255,255,0.6)"
                                        />
                                    </View>
                                ))}
                            </View>
                        ) : songs.length === 0 ? (
                            <View style={styles.pill}>
                                <Text style={styles.pillLoading}>
                                    {t("banner.empty")}
                                </Text>
                            </View>
                        ) : (
                            songs.map(song => (
                                <View
                                    key={`${song.platform}-${song.id}`}
                                    style={styles.pill}>
                                    <View style={styles.pillIcon}>
                                        <Icon
                                            name="musical-note"
                                            size={rpx(17)}
                                            color="#C75F38"
                                        />
                                    </View>
                                    <View style={styles.pillInfo}>
                                        <Text
                                            numberOfLines={1}
                                            style={styles.pillTitle}>
                                            {song.title}
                                        </Text>
                                        <Text
                                            numberOfLines={1}
                                            style={styles.pillArtist}>
                                            {song.artist || t("banner.unknownArtist")}
                                        </Text>
                                    </View>
                                </View>
                            ))
                        )}
                    </View>
                </View>
            </LinearGradient>
        </Pressable>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        paddingHorizontal: rpx(32),
        marginTop: rpx(8),
    },
    banner: {
        height: rpx(360),
        borderRadius: rpx(32),
        overflow: "hidden",
    },
    orbGlow: {
        position: "absolute",
    },
    orb: {
        position: "absolute",
    },
    star: {
        position: "absolute",
        backgroundColor: "rgba(255,255,255,0.85)",
    },
    hill: {
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 0,
    },
    hillBack: {
        height: rpx(110),
        borderTopLeftRadius: rpx(160),
        borderTopRightRadius: rpx(220),
        transform: [{ rotate: "-4deg" }],
    },
    hillFront: {
        height: rpx(76),
        borderTopLeftRadius: rpx(200),
        borderTopRightRadius: rpx(140),
        transform: [{ rotate: "3deg" }],
    },
    darkScrim: {
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        backgroundColor: "rgba(20, 14, 12, 0.34)",
    },
    copyRow: {
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        padding: rpx(30),
    },
    copy: {
        flex: 1,
        marginRight: rpx(20),
    },
    title: {
        color: "#FFFFFF",
        fontSize: rpx(48),
        fontWeight: "800",
        letterSpacing: rpx(1),
        lineHeight: rpx(60),
        textShadowColor: "rgba(72,44,28,0.4)",
        textShadowOffset: { width: 0, height: rpx(3) },
        textShadowRadius: rpx(10),
    },
    sub: {
        color: "rgba(255,255,255,0.95)",
        fontSize: rpx(21),
        fontWeight: "500",
        letterSpacing: rpx(0.6),
        marginTop: rpx(10),
        textShadowColor: "rgba(72,44,28,0.5)",
        textShadowOffset: { width: 0, height: rpx(1) },
        textShadowRadius: rpx(4),
    },
    cta: {
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        marginTop: rpx(20),
        paddingHorizontal: rpx(20),
        paddingVertical: rpx(10),
        borderRadius: rpx(24),
        backgroundColor: "rgba(255,255,255,0.94)",
    },
    ctaText: {
        color: "#C75F38",
        fontSize: rpx(22),
        fontWeight: "700",
        marginRight: rpx(8),
    },
    // 右侧容器：无背景、无边框，仅作纵向排布，让胶囊直接悬浮在天空上
    // 骨架组需要自带 gap：父级 gap 只作用于直接子元素，骨架被包了一层
    skeletonGroup: {
        gap: rpx(7),
    },
    songPanel: {
        width: rpx(300),
        justifyContent: "center",
        gap: rpx(7),
    },
    // 每首歌一个独立小胶囊：更紧凑，展示更多首；浅色磨砂底+柔和悬浮阴影
    pill: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: rpx(12),
        paddingVertical: rpx(6),
        borderRadius: rpx(999),
        backgroundColor: "rgba(255,255,255,0.8)",
        shadowColor: "rgba(74,46,32,0.18)",
        shadowOffset: { width: 0, height: rpx(2) },
        shadowOpacity: 1,
        shadowRadius: rpx(5),
        elevation: 3,
    },
    pillIcon: {
        width: rpx(30),
        height: rpx(30),
        borderRadius: rpx(16),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(199,95,56,0.12)",
        marginRight: rpx(10),
    },
    pillInfo: {
        flex: 1,
        marginRight: rpx(4),
    },
    pillTitle: {
        color: "#4A2E20",
        fontSize: rpx(19),
        fontWeight: "700",
    },
    pillArtist: {
        color: "rgba(74,46,32,0.58)",
        fontSize: rpx(14),
        marginTop: rpx(1),
    },
    pillLoading: {
        color: "#8A6A55",
        fontSize: rpx(18),
        paddingVertical: rpx(8),
    },
    }),
);
