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
    const [controlH, setControlH] = useState(0);
    const [headerH, setHeaderH] = useState(0);
    const [leftW, setLeftW] = useState(width / 2);

    useEffect(() => {
        setStage(prev =>
            prev.width === width && prev.height === height
                ? prev
                : { width, height },
        );
    }, [width, height]);

    // 全部用 dp 常量：横屏高度本来就紧，再经 rpx（按短边缩放）会二次放大一圈
    const PAD_TOP = 4;
    const PAD_BOTTOM = 8;
    const GAP_HEADER = 6;
    const GAP_CONTROL = 10;
    const HEADER_FALLBACK = 44;
    const CONTROL_FALLBACK = 104;
    // 封面绝对封顶放宽：矮横屏可用高度有限，够大就让它吃满；480dp 以上才封顶
    const DISC_MAX = 520;

    // 实测优先、测不到时用兜底值：首帧不会算出一个巨大的封面再跳小
    const headerReal = headerH || HEADER_FALLBACK;
    const controlReal = controlH || CONTROL_FALLBACK;
    const reserved =
        PAD_TOP +
        PAD_BOTTOM +
        headerReal +
        GAP_HEADER +
        controlReal +
        GAP_CONTROL;
    const availH = Math.max(120, stage.height - reserved);
    /*
     * 歌名挪到左栏封面正上方后，标题块本身要占高度（标题 + 歌手 + 间距约 46dp），
     * 先把它从可用高度里扣掉，再把剩下的全给封面——这样封面能比旧版大一圈，
     * 又不至于把控制区挤出去。
     */
    const TITLE_BLOCK_H = 44;
    const GAP_TITLE = 6;
    const discDiameter = Math.max(
        120,
        Math.min(
            leftW * 0.96,
            availH - TITLE_BLOCK_H - GAP_TITLE,
            DISC_MAX,
        ),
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
            {/* 顶栏：返回键 + 歌名/歌手（与屏幕上沿留呼吸距） */}
            <View
                style={[styles.wideHeader, { paddingTop: PAD_TOP }]}
                onLayout={e => {
                    const h = e.nativeEvent.layout.height;
                    if (h > 0) setHeaderH(h);
                }}>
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
                    <Icon
                        name="arrow-left"
                        size={20}
                        color={palette.text}
                    />
                </Pressable>
            </View>

            <View style={styles.wideRow}>
                {/* 左栏：封面 + 底部控制区 */}
                <View
                    style={[
                        styles.wideLeft,
                        { paddingTop: GAP_HEADER, paddingBottom: PAD_BOTTOM },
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
                        style={[styles.wideCoverStage, { height: discDiameter }]}>
                        <RoundCover
                            diameter={discDiameter}
                            onPress={() => navigate(ROUTE_PATH.LYRIC_DETAIL)}
                        />
                    </View>
                    <View
                        style={[
                            styles.wideControlBlock,
                            { marginTop: GAP_CONTROL },
                        ]}
                        onLayout={e => {
                            const h = e.nativeEvent.layout.height;
                            if (h > 0) setControlH(h);
                        }}>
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
                        wideMaxWidth={Math.min(stage.width * 0.44, 560)}
                        onTurnPageClick={() => navigate(ROUTE_PATH.LYRIC_DETAIL)}
                    />
                </View>
            </View>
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
    wideBackBtn: {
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
        marginBottom: 6,
    },
    wideLeftTitle: {
        fontSize: 18,
        fontWeight: "600",
        letterSpacing: 0.2,
        includeFontPadding: false,
        textAlign: "center",
        maxWidth: "92%",
    },
    wideLeftArtist: {
        fontSize: 12,
        marginTop: 3,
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
        // 高度由 JS 算出后直接写死（见 discDiameter）：不再用 flex 抢剩余高度，
        // 否则矮屏上它会把下面的控制区挤没
        flexGrow: 0,
        flexShrink: 0,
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
