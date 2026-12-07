import AppText from "@ft/base/appText";
import { fontWeightConst } from "@ft/tokens/uiConst";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useMemo } from "react";
import { StyleSheet } from "react-native";

interface IProps {
    text: string;
    /** 该 Tab 是否选中（决定字重） */
    focused: boolean;
    /** 该 Tab 的主色，由 react-native-tab-view 传入 */
    color: string;
    /** 标签宽度，默认与各页 Tab 栏统一为 160rpx */
    width?: number;
    accessibilityLabel?: string;
}

/**
 * Tab 栏标签：宽度/字重是静态排版，进 StyleSheet（宽度随视口走 responsiveStyles）；
 * 只有「选中态」与「文字颜色」是渲染期才知道的，用 useMemo 合成一层，避免每帧新建对象。
 */
export default function TabLabel({
    text,
    focused,
    color,
    width = 160,
    accessibilityLabel,
}: IProps) {
    const dynamicStyle = useMemo(() => ({ color, width: rpx(width) }), [color, width]);
    return (
        <AppText
            numberOfLines={1}
            accessibilityLabel={accessibilityLabel ?? text}
            style={[styles.label, focused ? styles.labelBold : styles.labelMedium, dynamicStyle]}>
            {text}
        </AppText>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        label: {
            textAlign: "center",
        },
        labelBold: {
            fontWeight: fontWeightConst.bolder,
        },
        labelMedium: {
            fontWeight: fontWeightConst.medium,
        },
    }),
);
