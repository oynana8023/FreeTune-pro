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
    // 内容组里歌词 12 行约 rpx(560)、间距与上下呼吸约 rpx(40)
    // 歌词行数提高后同步修正预留，避免封面把歌词挤出屏幕。
    const nonCover = rpx(560) + rpx(40);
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
                {/* 上大下小的占位：把「封面 + 12 行歌词」整体压向控制区，
                    歌词与进度条之间只留一小段呼吸距 */}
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
 * 横屏/平板双栏播放器：顶部「歌名 + 歌手」/ 左「封面 + 控制」/ 右「纯歌词」。
 *
 * - 顶部一行：返回键 + 歌名/歌手，与屏幕上沿留呼吸距，不再压在封面上
 * - 左右各 50%，中间一道极细分割线暗示分区
 * - 右栏只有滚动歌词（点击进歌词页）
 * - 左栏：封面吃「顶栏」与「控制区」之间的全部高度，直径由实测倒推；
 *   控制区贴左栏底部、下方留呼吸距。
 *   旧算法按短边比例封顶（0.42×360≈151dp），矮横屏上把封面压得很小——
 *   这正是「横屏封面太小」的根因，故改为「可用高度优先、480dp 绝对封顶」。
 */
function WidePlayerLayout() {
    const navigate = useNavigate();
    const navigation = useNavigation();
    const palette = useConceptPalette();
    const musicItem = useCurrentMusic();
    const fg = usePlayerForeground();
    const { width, height } = useWindowSize();

    const [stage, setStage] = useState({ width, height });
    const [leftW, setLeftW] = useState(width / 2);
    /* 封面容器实测尺寸：宽高都给到才敢定直径，避免「算大了一点 → 底栏被顶出屏幕」 */
    const [coverBox, setCoverBox] = useState({ width: 0, height: 0 });

    useEffect(() => {
        setStage(prev =>
            prev.width === width && prev.height === height
                ? prev
                : { width, height },
        );
    }, [width, height]);

    /*
     * 【顶部空间用满】旧版顶栏是一条独立的 44dp 横条（返回键 + 标题），
     * 左栏从横条下方才开始，屏幕上沿因此留出一条永远空着的带子。
     * 现在返回键改成浮在上层的圆形按钮，左右两栏都从 PAD_TOP 起排：
     * 歌名与返回键同一水平线，歌词也直接顶到屏幕上沿。
     */
    const PAD_TOP = 4;
    const PAD_BOTTOM = 12;
    const GAP_CONTROL = 10;
    const GAP_TITLE = 12;
    // 封面绝对封顶：矮横屏根本碰不到，高屏（平板/折叠内屏）才起约束
    const DISC_MAX = 560;

    /*
     * 【封面尺寸改为实测】旧实现拿「屏幕高度 − 顶栏/控制区常量」倒推直径，
     * 控制区一旦比预留值高一点，左栏整体就溢出，最底下那排图标直接被顶到屏幕外。
     * 现在封面容器自己 flex:1 吃掉「歌名」和「控制区」之间的全部剩余高度，
     * 再把它实测到的宽高反过来定直径：布局不溢出，封面也拿到了能拿的最大尺寸。
     */
    const discDiameter = Math.max(
        120,
        coverBox.height > 40
            ? Math.min(coverBox.width * 0.98, coverBox.height, DISC_MAX)
            : leftW * 0.9,
    );

    const title = typeof musicItem?.title === "string" ? musicItem.title : "";
    const artist =
        typeof musicItem?.artist === "string" ? musicItem.artist : "";

    return (
        <View
            style={styles.widePage}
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
            <View style={styles.wideRow}>
                {/* 左栏：封面 + 底部控制区 */}
                <View
                    style={[
                        styles.wideLeft,
                        { paddingTop: PAD_TOP, paddingBottom: PAD_BOTTOM },
                    ]}
                    onLayout={e => {
                        const { width: w } = e.nativeEvent.layout;
                        if (w > 0 && w !== leftW) setLeftW(w);
                    }}>
                    {/* 歌名/歌手：居中压在封面正上方。字号比旧顶栏的一行标题小一档，
                        让眼睛先看到封面，而不是被一行大字抢先 */}
                    <View style={styles.wideLeftTitleBlock}>
                        <Text
                            numberOfLines={1}
                            ellipsizeMode="tail"
                            style={[
                                styles.wideLeftTitle,
                                { color: fg.primary },
                            ]}>
                            {title}
                        </Text>
                        {artist ? (
                            <Text
                                numberOfLines={1}
                                ellipsizeMode="tail"
                                style={[
                                    styles.wideLeftArtist,
                                    { color: fg.secondary },
                                ]}>
                                {artist}
                            </Text>
                        ) : null}
                    </View>
                    <View
                        style={[styles.wideCoverStage, { marginTop: GAP_TITLE }]}
                        onLayout={e => {
                            const { width: w, height: h } =
                                e.nativeEvent.layout;
                            if (
                                w > 0 &&
                                h > 0 &&
                                (w !== coverBox.width || h !== coverBox.height)
                            ) {
                                setCoverBox({ width: w, height: h });
                            }
                        }}>
                        <RoundCover
                            diameter={discDiameter}
                            onPress={() => navigate(ROUTE_PATH.LYRIC_DETAIL)}
                        />
                    </View>
                    <View
                        style={[
                            styles.wideControlBlock,
                            { marginTop: GAP_CONTROL },
                        ]}>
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
                        /*
                         * 当前行停靠在可视区 62% 高度处：上方多露出几行已唱歌词，
                         * 歌词整体视觉重心随之上移，右栏顶部不再是一片空白。
                         */
                        anchorRatio={0.62}
                        /* 双栏里歌词不该再留 48dp 上下外边距，否则顶部又空一条 */
                        edgeMargin={0}
                        wideMaxWidth={Math.min(stage.width * 0.44, 560)}
                        onTurnPageClick={() => navigate(ROUTE_PATH.LYRIC_DETAIL)}
                    />
                </View>
            </View>

            {/* 返回键：浮在左上角，与歌名同一条水平线起排 */}
            <Pressable hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={i18n.t("common.back")}
                onPress={() => navigation.goBack()}
                style={({ pressed }) => [
                    styles.wideBackBtn,
                    {
                        top: PAD_TOP,
                        backgroundColor: palette.surfaceGlass,
                        opacity: pressed ? 0.6 : 1,
                    },
                ]}>
                <Icon name="arrow-left" size={20} color={palette.text} />
            </Pressable>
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
        flex: 1.35,
        // 允许收缩到 0：矮屏/内容较高时优先让占位块收缩，避免整体溢出
        minHeight: 0,
    },
    bottomSpacer: {
        // 只留一点点呼吸：多出来的高度全部给歌词，不再在歌词和进度条之间堆空白
        flex: 0.12,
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
    widePage: {
        flex: 1,
        width: "100%",
    },
    // 顶栏：返回键 + 歌名/歌手同一行，横屏高度紧，不再单开一条纯标题栏
    wideHeader: {
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 12,
        columnGap: 8,
    },
    // 浮层按钮：不占布局高度，两栏因此能直接顶到屏幕上沿
    wideBackBtn: {
        position: "absolute",
        left: 12,
        zIndex: 2,
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: "center",
        justifyContent: "center",
    },
    wideTitleBlock: {
        flex: 1,
        minWidth: 0,
        // 歌名与返回键之间留出间距，文字不被圆底压住
        paddingRight: 8,
    },
    /* 左栏标题：封面正上方、水平居中，字号刻意小于旧顶栏的一行大字 */
    wideLeftTitleBlock: {
        width: "100%",
        alignItems: "center",
        // 左右留出返回键的位置，长歌名不会被圆底压住
        paddingHorizontal: 56,
    },
    wideLeftTitle: {
        fontSize: 17,
        fontWeight: "600",
        letterSpacing: 0.2,
        includeFontPadding: false,
        textAlign: "center",
        maxWidth: "92%",
    },
    wideLeftArtist: {
        fontSize: 11.5,
        marginTop: 2,
        opacity: 0.85,
        includeFontPadding: false,
        textAlign: "center",
        maxWidth: "92%",
    },
    wideRow: {
        flex: 1,
        width: "100%",
        flexDirection: "row",
        alignItems: "stretch",
    },
    wideLeft: {
        flex: 1,
        // 关键：禁止内容固有宽度把这一栏撑开，保证两栏严格 50/50
        minWidth: 0,
        alignItems: "center",
        // 标题贴顶 → 封面居中偏上 → 控制区贴底：中间的弹性留在封面和控制区之间
        justifyContent: "space-between",
        paddingHorizontal: 10,
    },
    wideCoverStage: {
        width: "100%",
        // 吃掉「歌名」与「控制区」之间的剩余高度，实测后再定封面直径：
        // 高度可控，绝不会把下面那排图标顶出屏幕
        flexGrow: 1,
        flexShrink: 1,
        alignItems: "center",
        justifyContent: "center",
    },
    wideDivider: {
        width: StyleSheet.hairlineWidth,
        marginVertical: 16,
    },
    wideRight: {
        flex: 1,
        // 与左栏对称：去掉 width:"100%" 与 flex 的冲突，靠 minWidth 守边界
        minWidth: 0,
        paddingHorizontal: 8,
    },
    wideControlBlock: {
        width: "100%",
        // 控制区按内容自身高度参与布局（实测后上报），不再 flex 抢高度
        flexGrow: 0,
        flexShrink: 0,
        justifyContent: "center",
    },
    }),
);
