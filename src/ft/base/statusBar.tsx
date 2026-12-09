import Theme from "@ft/theme";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import React, { useMemo } from "react";
import { StatusBar, StatusBarProps, StyleSheet, View } from "react-native";

// RN 0.88 的 StatusBarProps 已无 backgroundColor：这里显式补回，供表层沿用旧写法
interface IStatusBarProps
    extends Omit<StatusBarProps, "backgroundColor"> {
    backgroundColor?: string;
    /** 沉浸页（视频 / 全屏）：不画占位条，直接藏掉系统状态栏，避免画面上沿一条异色框 */
    hidden?: boolean;
}

export default function (props: IStatusBarProps) {
    const palette = useConceptPalette();
    const { dark } = Theme.useTheme();
    // RN 0.88 起 StatusBar 不再接受 backgroundColor（强制 edge-to-edge），
    // 底色统一由下方占位 View 承担，保证视觉不变。
    const { barStyle, hidden } = props;
    const backgroundColor = props.backgroundColor;
    // 暖阳亮色底部是浅杏（#FBE3C6），白色图标几乎不可见：
    // 未显式指定时按主题推导（旧版硬写 light-content，在亮色下看不清，这里修正）
    const resolvedBarStyle = barStyle ?? (dark ? "light-content" : "dark-content");
    const holderStyle = useMemo(
        () => ({ backgroundColor: backgroundColor ?? palette.gradient[0] }),
        [backgroundColor, palette.gradient],
    );

    if (hidden) {
        // 沉浸页：连占位条一起收掉，画面顶到屏幕最上沿（系统栏由沉浸式统一隐藏）
        return <StatusBar hidden barStyle={resolvedBarStyle} />;
    }

    return (
        <>
            <StatusBar barStyle={resolvedBarStyle} />
            {/* 位置与层级是静态的，进 StyleSheet；只有底色随主题/入参变化，走 useMemo */}
            <View style={[styles.holder, holderStyle]} />
        </>
    );
}

const styles = StyleSheet.create({
    holder: {
        position: "absolute",
        top: 0,
        zIndex: 10000,
        width: "100%",
        height: StatusBar.currentHeight,
    },
});
