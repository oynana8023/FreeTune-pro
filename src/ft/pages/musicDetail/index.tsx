import Text from "@ft/base/appText";
import Icon from "@ft/base/icon";
import StatusBar from "@ft/base/statusBar";
import { useFoldableLayout, useWindowSize } from "@ft/hooks/useOrientation";
import i18n from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_DUAL_PANE_WIDTH } from "@ft/tokens/uiTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { useNavigation } from "@react-navigation/native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import React, { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import Config from "@/compat/appConfig";
import { useCurrentMusic } from "@/compat/trackPlayer";

import Background from "./components/background";
import Lyric from "./components/content/lyric";
import PlayerBottom from "./components/shell/PlayerBottom";
import PlayerHeader from "./components/shell/PlayerHeader";
import RoundCover from "./components/shell/RoundCover";
import SongInfo from "./components/shell/SongInfo";
import usePlayerForeground from "./hooks/usePlayerForeground";


/**
 * 播放页（暖阳主题）
 *
 * 竖屏：顶栏 + 大封面 + 歌词预览 + 进度/控制（沉浸单栏，保持不变）。
 *
 * 横屏 / 折叠展开 / 平板（dualPane）——按用户要求重做为「左功能 / 右纯歌词」：
 *   - 左上角：返回键（绝对定位，横跨页面左上角）
 *   - 左右 50/50 平分
 *   - 左栏：上方转动黑胶封面（点击进歌词页）+ 歌名/歌手 + 下方控制区（进度+按钮）
 *   - 右栏：只有滚动歌词（点击歌词进歌词页），不放任何其它控件
 */
export default function MusicDetail() {
    const dualPane = useFoldableLayout() === "dualPane";

    useEffect(() => {
        const needAwake = Config.getConfig("basic.musicDetailAwake");
        if (needAwake) {
            activateKeepAwakeAsync();
        }
        return () => {
            if (needAwake) {
                deactivateKeepAwake();
            }
        };
    }, []);

    return (
        <>
            <Background />
            <SafeAreaView style={globalStyle.fwflex1}>
                <StatusBar backgroundColor="transparent" />
                <View
                    style={[
                        style.bodyWrapper,
                        dualPane && style.bodyWrapperWide,
                    ]}>
                    {dualPane ? (
                        <WidePlayerLayout />
                    ) : (
                        <PortraitPlayerLayout />
                    )}
                </View>
            </SafeAreaView>
        </>
    );
}

/**
 * 竖屏单栏播放器：独立组件，不复用任何横屏样式。
 *
 * 布局顺序与竖屏原始设计一致：顶栏 → 封面 → 歌词预览 → 侧按钮 → 控制区。
 * 【重叠修复】旧版 stage 里 RoundCover 的 container 是 flex:1（无固定高度），
 * 矮屏下 flex 收缩会把 lyricArea 压没，SongInfo 的 5 行歌词溢出压到封面上。
 * 现在用实测尺寸给封面一个确定高度，歌词区拿剩余空间且 minHeight 兜底，
 * 各块互不侵占。
 */
function PortraitPlayerLayout() {
    const navigate = useNavigate();
    const { width, height } = useWindowSize();

    /*
     * 【竖屏垂直分布重做】旧实现 lyricArea 用 flex:1 + justifyContent:center，
     * 在整个剩余空间里把歌词垂直居中：长屏（如 20:9）上剩余空间极大，歌词被顶到
     * 中间偏下、封面显得贴顶、歌词与控制区之间堆出一大片空白——即用户反馈的
     * 「留白又回来了 / 封面太靠上」。
     *
     * 新实现：把「封面 + 歌词 + 侧按钮」当作一个固定内容组，用两个等权 flex 占位块
     * 上下夹持，使内容组在 header 与 PlayerBottom 之间的可用区里真正垂直居中；
     * 空白均分到上下两侧，不再单堆在歌词下方。封面直径按可用高度与宽度共同约束，
     * 不同尺寸/长宽比的机型都能保持协调比例，不贴顶也不压控制区。
     */
    const headerH = rpx(150);
    // PlayerBottom：进度(约 rpx70) + 控制行(rpx160) + 5 图标底栏(rpx80) + padding，预留约 rpx(330)
    const bottomReserve = rpx(330);
    const usableHeight = Math.max(rpx(400), height - headerH - bottomReserve);
    // 内容组里歌词 7 行约 rpx(300)、间距约 rpx(24)、上下呼吸约 rpx(40)
    // 收藏/更多已移到底栏，不再占用竖屏中部空间；省下的高度给封面与歌词。
    const nonCover = rpx(300) + rpx(24) + rpx(40);
    const coverAllowance = Math.max(rpx(150), usableHeight - nonCover);
    // 宽高双重约束：短屏不让封面挤占歌词，宽屏不让封面按宽度失控放大
    const discSize = Math.max(
        rpx(200),
        Math.min(width * 0.62, coverAllowance, height * 0.42),
    );

    return (
        <View style={globalStyle.flex1}>
            <PlayerHeader
                onCoverPress={() => navigate(ROUTE_PATH.LYRIC_DETAIL)}
            />
            <View style={styles.portraitCenter}>
                {/* 上下不等权占位：上 0.8 / 下 1.2，让内容组略微偏上，
                    既避免封面贴顶，也不把封面压得太低 */}
                <View style={styles.topSpacer} />
                {/* 封面：明确高度 = 直径，杜绝 flex 测量异常 */}
                <View style={[styles.stage, { height: discSize }]}>
                    <RoundCover
                        diameter={discSize}
                        onPress={() => navigate(ROUTE_PATH.LYRIC_DETAIL)}
                    />
                </View>
                {/* 歌词预览：内容驱动，不再 flex:1 撑出大空白。
                    收藏/更多按钮已移到底部评论两侧，这里留出更多行歌词。 */}
                <View style={styles.lyricArea}>
                    <SongInfo onPress={() => navigate(ROUTE_PATH.LYRIC_DETAIL)} />
                </View>
                <View style={styles.bottomSpacer} />
            </View>
            <PlayerBottom />
        </View>
    );
}

/**
 * 横屏/平板双栏播放器：左「封面 + 控制」/ 右「纯歌词」。
 *
 * - 返回键绝对定位在整页左上角，不占用左右栏的布局空间。
 * - 左右各 50%，中间一道极细分割线暗示分区。
 * - 右栏歌词隐藏底部操作栏（A/循环/搜索/译/更多），只保留歌词滚动。
 */
function WidePlayerLayout() {
    const navigate = useNavigate();
    const navigation = useNavigation();
    const palette = useConceptPalette();
    const { width, height } = useWindowSize();

    /*
     * 【布局根因修复】旧版用 maxWidth: halfWidth + width:"100%" 约束两栏，
     * 再用 shortSide*0.46 算封面固定直径。旋转瞬间 useWindowDimensions 可能
     * 仍是上一帧的竖屏值，halfWidth 变小会把两栏同时压窄；同时封面直径
     * + 控制区固定高度会超过实际可用高度，flex 居中溢出后内容被挤到左侧，
     * 表现为「封面溢出 + 控件堆在左边 + 右栏空白」。
     *
     * 现在以 onLayout 实测尺寸为唯一布局依据（useWindowDimensions 只做初值
     * 和变化兜底），两栏只用 flex:1 + minWidth:0 平分，不再设 maxWidth；
     * 封面直径由左栏实测宽高倒推，并在高度上预留标题/控制区，保证不溢出。
     */
    const [stage, setStage] = useState({ width, height });
    const [left, setLeft] = useState({ width: width / 2, height });

    useEffect(() => {
        setStage(prev =>
            prev.width === width && prev.height === height
                ? prev
                : { width, height },
        );
    }, [width, height]);

    /*
     * 【比例重做】旧版用「左栏高度 - 固定 232dp」反推封面，横屏矮屏上封面只剩
     * 一百多 dp，而控制区高度是写死的 150dp 左右 —— 结果封面小而控件大，比例失调。
     *
     * 现在改成按空间比例分配：左栏 = 标题(固定) + 封面区(flex 2) + 控制区(flex 1)，
     * 封面区实测后按 min(可用宽 0.92, 可用高 0.94) 求直径，稳定占容器约 2/3。
     */
    const [coverBox, setCoverBox] = useState({ width: 0, height: 0 });
    const discDiameter =
        coverBox.width > 0
            ? Math.max(
                  96,
                  Math.min(
                      coverBox.width * 0.92,
                      coverBox.height * 0.94,
                      520,
                  ),
              )
            : // 首帧（onLayout 还没回来）按左栏尺寸估算，避免直径 0 闪一下
              Math.max(96, Math.min(left.width * 0.9, left.height * 0.55, 520));

    return (
        <View
            style={styles.wideRow}
            onLayout={e => {
                const { width: w, height: h } = e.nativeEvent.layout;
                if (w > 0 && h > 0) {
                    setStage(prev =>
                        prev.width === w && prev.height === h
                            ? prev
                            : { width: w, height: h },
                    );
                }
            }}>
            {/* 左上角返回键：绝对定位，不挤占左右栏 */}
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={i18n.t("common.back")}
                onPress={() => navigation.goBack()}
                style={({ pressed }) => [
                    styles.wideBackBtn,
                    {
                        backgroundColor: palette.surfaceGlass,
                        opacity: pressed ? 0.6 : 1,
                    },
                ]}>
                <Icon name="arrow-left" size={rpx(40)} color={palette.text} />
            </Pressable>

            {/* 左栏：上封面（点击进歌词页）+ 标题 + 下控制区 */}
            <View
                style={styles.wideLeft}
                onLayout={e => {
                    const { width: w, height: h } = e.nativeEvent.layout;
                    if (w > 0 && h > 0) {
                        setLeft(prev =>
                            prev.width === w && prev.height === h
                                ? prev
                                : { width: w, height: h },
                        );
                    }
                }}>
                {/* 横屏左栏：歌名在【封面顶部】——封面下不再压歌名（旧版放下方
                    既挤占封面又不符合用户预期）。标题与封面之间留出呼吸间隙，不顶拢。 */}
                <WideSongTitle />
                {/* 封面区 flex 2：实测自身尺寸后按 min(宽,高) 定直径，占容器约 2/3 */}
                <View
                    style={styles.wideCoverStage}
                    onLayout={e => {
                        const { width: w, height: h } = e.nativeEvent.layout;
                        if (w > 0 && h > 0) {
                            setCoverBox(prev =>
                                prev.width === w && prev.height === h
                                    ? prev
                                    : { width: w, height: h },
                            );
                        }
                    }}>
                    <RoundCover
                        diameter={discDiameter}
                        onPress={() => navigate(ROUTE_PATH.LYRIC_DETAIL)}
                    />
                </View>
                <View style={styles.wideControlBlock}>
                    <PlayerBottom compact />
                </View>
            </View>

            {/* 中间分割线 */}
            <View
                style={[
                    styles.wideDivider,
                    { backgroundColor: palette.divider },
                ]}
            />

            {/* 右栏：只有滚动歌词，点击歌词进歌词页 */}
            <View style={styles.wideRight}>
                <Lyric
                    hideOperations
                    blankRatio={0.3}
                    wideMaxWidth={Math.min(stage.width * 0.44, 560)}
                    onTurnPageClick={() => navigate(ROUTE_PATH.LYRIC_DETAIL)}
                />
            </View>
        </View>
    );
}

/** 横屏左栏歌曲标题 */
function WideSongTitle() {
    const musicItem = useCurrentMusic();
    const fg = usePlayerForeground();
    return (
        <View style={styles.titleGroup}>
            <Text
                numberOfLines={1}
                style={[styles.wideTitle, { color: fg.primary }]}>
                {musicItem?.title ?? "--"}
            </Text>
            <Text
                numberOfLines={1}
                style={[styles.wideArtist, { color: fg.secondary }]}>
                {musicItem?.artist ?? ""}
            </Text>
        </View>
    );
}

const style = StyleSheet.create({
    bodyWrapper: {
        width: "100%",
        flex: 1,
        flexDirection: "row",
    },
    bodyWrapperWide: {
        maxWidth: MAX_DUAL_PANE_WIDTH,
        alignSelf: "center",
    },
});

const styles = responsiveStyles(() =>
    StyleSheet.create({
    // ==== 竖屏单栏（独立，与横屏样式不共用） ====
    // 封面/歌词/按钮作为一个内容组，在可用区里上下居中
    portraitCenter: {
        flex: 1,
        width: "100%",
        alignItems: "center",
        justifyContent: "center",
    },
    topSpacer: {
        flex: 0.8,
        // 允许收缩到 0：矮屏/内容较高时优先让占位块收缩，避免整体溢出
        minHeight: 0,
    },
    bottomSpacer: {
        flex: 1.2,
        minHeight: 0,
    },
    stage: {
        width: "100%",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        paddingHorizontal: rpx(16),
    },
    lyricArea: {
        width: "100%",
        justifyContent: "center",
        flexShrink: 0,
        // 封面与歌词之间留出呼吸感，不再紧贴
        marginTop: rpx(20),
    },
    // ==== 横屏双栏 ====
    wideRow: {
        flex: 1,
        width: "100%",
        flexDirection: "row",
        alignItems: "stretch",
    },
    wideBackBtn: {
        position: "absolute",
        top: rpx(16),
        left: rpx(20),
        zIndex: 10,
        width: rpx(76),
        height: rpx(76),
        borderRadius: rpx(38),
        alignItems: "center",
        justifyContent: "center",
    },
    wideLeft: {
        flex: 1,
        // 关键：禁止内容固有宽度把这一栏撑开，保证两栏严格 50/50
        minWidth: 0,
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 12,
        paddingTop: 8,
    },
    wideCoverStage: {
        width: "100%",
        flex: 2,
        minHeight: 0,
        alignItems: "center",
        justifyContent: "center",
    },
    wideDivider: {
        width: StyleSheet.hairlineWidth,
        marginVertical: rpx(32),
    },
    wideRight: {
        flex: 1,
        // 与左栏对称：去掉 width:"100%" 与 flex 的冲突，靠 minWidth 守边界
        minWidth: 0,
        paddingHorizontal: 8,
    },
    // 标题位于封面顶部：改 bottom 间距与封面拉开呼吸位，不贴拢封面
    titleGroup: {
        width: "100%",
        alignItems: "center",
        marginTop: rpx(8),
        marginBottom: rpx(10),
    },
    wideTitle: {
        fontSize: rpx(34),
        fontWeight: "800",
        includeFontPadding: false,
    },
    wideArtist: {
        fontSize: rpx(21),
        marginTop: rpx(3),
        includeFontPadding: false,
    },
    wideControlBlock: {
        width: "100%",
        flex: 1,
        minHeight: 0,
        justifyContent: "center",
        // 封面与控制区之间留呼吸距，避免控件顶到封面
        marginTop: rpx(10),
    },
    }),
);
