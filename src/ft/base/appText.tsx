import { APP_FONT_FAMILY } from "@ft/tokens/font";
import React from "react";
import { Text, TextProps, StyleSheet } from "react-native";

/**
 * 全局默认字体 Text 封装
 *
 * 项目里有部分历史代码直接使用 react-native 的 <Text>（未走 ThemeText）。
 * 这些文件通过别名把 Text 指向本组件，从而统一套用暖阳主题字体（霞鹜文楷），
 * 保证全 App 字体一致，无需逐个改写 JSX。
 *
 * 本组件保持与 RN Text 完全一致的 API 与行为，仅默认注入 fontFamily；
 * 调用方显式传入的 style.fontFamily 仍可覆盖。
 */
export default function AppText(props: TextProps) {
    const { style } = props;
    return (
        <Text
            {...props}
            style={[styles.font, style]}
            allowFontScaling={props.allowFontScaling ?? true}
            maxFontSizeMultiplier={props.maxFontSizeMultiplier ?? 1.2}
        />
    );
}

const styles = StyleSheet.create({
    font: {
        fontFamily: APP_FONT_FAMILY,
    },
});
