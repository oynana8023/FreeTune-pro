/**
 * 封面播放列表（Cover Flow）尺寸推导
 *
 * 这个文件是整块「唱片墙」唯一的参数来源：组件里不允许再出现写死的尺寸，
 * 想调手感只改这里，然后跑 metrics.test.ts 确认没有越界。
 *
 * 设计口径：
 * - 轴只由窗口宽高决定（宽 > 高走横屏墙，否则走竖屏流），显式传 axis 只给单测/预览用；
 * - 档位不能只看宽度：手机横屏是 915×412，宽度已经落在 expanded 档，
 *   但它只有 412 高，按平板「宽度 26%」算出来的封面会顶到天际，
 *   因此矮窗（高 < 480）一律降级到 medium；
 * - 两个轴的步长公式不同：竖屏的倒影排在封面下方，是真实占位；
 *   横屏的倒影挂在封面下方，不参与水平位移。
 */

export type CoverFlowAxis = "vertical" | "horizontal";
export type CoverFlowLayout = "compact" | "medium" | "expanded";

export interface CoverFlowMetrics {
    axis: CoverFlowAxis;
    layout: CoverFlowLayout;
    /** 封面边长（dp，正方形） */
    coverSize: number;
    /** 相邻封面间距（dp） */
    gap: number;
    /** 滚动步长：磁吸、索引、居中 padding 都基于它 */
    stride: number;
    /** 偏转角（度） */
    angle: number;
    /** 邻卡相对正中的缩放差，正中恒为 1 */
    scaleFalloff: number;
    /** 邻卡相对正中的透明度差 */
    opacityFalloff: number;
    /** 倒影高度，0 表示关闭 */
    reflectionHeight: number;
    /** 倒影不透明度 */
    reflectionOpacity: number;
    /** 两端渐隐的方向 */
    edgeFadeAxis: CoverFlowAxis;
    /** 两端渐隐的厚度 */
    edgeFadeWidth: number;
    /** 底部歌名字号 */
    titleSize: number;
    /** 歌手字号 */
    subtitleSize: number;
}

export interface ResolveParams {
    width: number;
    height: number;
    /** 显式覆盖轴，正常业务不要传 */
    axis?: CoverFlowAxis;
    /** 低端机 / 车机常亮可关掉倒影 */
    reflection?: boolean;
}

const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

/** 超宽屏：宽高比 ≥ 2.1 且高度够，才算「车机式」超宽，角更陡、封面封顶 */
const ULTRA_WIDE_RATIO = 2.1;
const ULTRA_WIDE_MIN_HEIGHT = 480;

export function resolveCoverFlowMetrics(params: ResolveParams): CoverFlowMetrics {
    const width = Math.max(1, params.width);
    const height = Math.max(1, params.height);
    const axis: CoverFlowAxis =
        params.axis ?? (width > height ? "horizontal" : "vertical");
    const withReflection = params.reflection ?? true;

    let layout: CoverFlowLayout;
    if (width < 600) {
        layout = "compact";
    } else if (height < 480 || width < 840) {
        layout = "medium";
    } else {
        layout = "expanded";
    }

    const titleSize =
        layout === "compact" ? 20 : layout === "medium" ? 22 : 24;
    const subtitleSize =
        layout === "compact" ? 13 : layout === "medium" ? 14 : 15;

    if (axis === "vertical") {
        // 「一张半」的观感：再宽就没有上下相邻封面的暗示了
        const coverSize = Math.round(
            clamp(Math.min(width * 0.62, height * 0.34), 180, 400),
        );
        const gap = Math.round(clamp(coverSize * 0.1, 14, 30));
        // 矮窗里倒影只会把底部歌名往下顶，收益低于成本
        const reflectionHeight =
            withReflection && height >= 520 ? Math.round(coverSize * 0.28) : 0;
        return {
            axis,
            layout,
            coverSize,
            gap,
            // 竖屏：倒影真实占位，间距算在两张封面之间
            stride: coverSize + reflectionHeight + gap,
            angle: 34,
            scaleFalloff: 0.14,
            opacityFalloff: 0.32,
            reflectionHeight,
            reflectionOpacity: 0.42,
            edgeFadeAxis: "vertical",
            edgeFadeWidth: 40,
            titleSize,
            subtitleSize,
        };
    }

    const ultraWide =
        width / height >= ULTRA_WIDE_RATIO && height >= ULTRA_WIDE_MIN_HEIGHT;

    let coverSize: number;
    if (layout === "compact") {
        coverSize = Math.min(width * 0.58, height * 0.36);
    } else if (layout === "medium") {
        // 612 高的屏按宽度算会让封面压住歌名，所以这里同时受高度约束
        coverSize = Math.min(width * 0.3, height * 0.5);
    } else {
        coverSize = width * 0.26;
    }
    if (ultraWide) {
        coverSize = Math.min(coverSize, 300);
    }
    coverSize = Math.round(clamp(coverSize, 140, 380));

    const gap = Math.round(clamp(coverSize * 0.09, 14, 36));
    const reflectionHeight =
        withReflection && height >= 520 ? Math.round(coverSize * 0.28) : 0;
    const angle = ultraWide
        ? 44
        : layout === "compact"
            ? 30
            : layout === "medium"
                ? 36
                : 40;

    return {
        axis,
        layout,
        coverSize,
        gap,
        // 横屏：倒影挂在封面下方，不参与水平位移
        stride: coverSize + gap,
        angle,
        scaleFalloff: 0.14,
        opacityFalloff: 0.32,
        reflectionHeight,
        reflectionOpacity: 0.42,
        edgeFadeAxis: "horizontal",
        edgeFadeWidth: ultraWide ? 120 : 72,
        titleSize,
        subtitleSize,
    };
}

/** 让第 index 张封面落在正中所需的列表内容 padding */
export function centeredPadding(metrics: CoverFlowMetrics, viewport: number) {
    return Math.max(0, (viewport - metrics.stride) / 2);
}
