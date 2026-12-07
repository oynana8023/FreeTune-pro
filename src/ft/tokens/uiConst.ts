import { CustomizedColors } from "@ft/hooks/useColors";
import rpx from "@ft/utils/rpx";

/**
 * 字号常量改为 getter：折叠展开/分屏后，ThemeText 在每次渲染读取时会
 * 按最新短边重算，避免“间距变了、字号没变”。
 * 注意：在模块顶层 StyleSheet.create 里读取仍会被固化一次，这类样式
 * 需要后续用动态 stylesheet 迁移。
 */
const fontSizeConst = {
    /** 标签 */
    get tag() {
        return rpx(20);
    },
    /** 描述文本等字体 */
    get description() {
        return rpx(22);
    },
    /** 副标题 */
    get subTitle() {
        return rpx(26);
    },
    /** 正文字体 */
    get content() {
        return rpx(28);
    },
    /** 标题字体 */
    get title() {
        return rpx(32);
    },
    /** appbar的字体 */
    get appbar() {
        return rpx(36);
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
