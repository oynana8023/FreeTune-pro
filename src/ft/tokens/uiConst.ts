import { CustomizedColors } from "@ft/hooks/useColors";
import rpx from "@ft/utils/rpx";
import { fontScaleFactor } from "@ft/utils/textScale";

/**
 * 字号常量改为 getter：折叠展开/分屏后，ThemeText 在每次渲染读取时会
 * 按最新短边重算，避免“间距变了、字号没变”。
 * 注意：在模块顶层 StyleSheet.create 里读取仍会被固化一次，这类样式
 * 需要后续用动态 stylesheet 迁移。
 */
/**
 * 字号 token 一律乘「字号档位系数」：设置里切小/标准/大后，
 * 已挂载的 ThemeText 会因订阅了档位而重渲染，这里的 getter 立刻给出新值。
 * 注意只放大字号、不动间距——间距也放大最容易把固定行高的列表撑破。
 */
const fontSizeConst = {
    /** 标签 */
    get tag() {
        return rpx(20) * fontScaleFactor();
    },
    /** 描述文本等字体 */
    get description() {
        return rpx(22) * fontScaleFactor();
    },
    /** 副标题 */
    get subTitle() {
        return rpx(26) * fontScaleFactor();
    },
    /** 正文字体 */
    get content() {
        return rpx(28) * fontScaleFactor();
    },
    /** 标题字体 */
    get title() {
        return rpx(32) * fontScaleFactor();
    },
    /** appbar的字体 */
    get appbar() {
        return rpx(36) * fontScaleFactor();
    },
};

const fontWeightConst = {
    regular: "400",
    medium: "500",
    semibold: "600",
    bold: "700",
    bolder: "800",
} as const;

const iconSizeConst = {
    get small() {
        return rpx(30);
    },
    get light() {
        return rpx(36);
    },
    get normal() {
        return rpx(42);
    },
    get big() {
        return rpx(60);
    },
    get large() {
        return rpx(72);
    },
};

type ColorKey = "normal" | "secondary" | "highlight" | "primary";
const colorMap: Record<ColorKey, keyof CustomizedColors> = {
    normal: "text",
    secondary: "textSecondary",
    highlight: "textHighlight",
    primary: "primary",
} as const;

export { fontSizeConst, fontWeightConst, iconSizeConst, colorMap };
export type { ColorKey };
