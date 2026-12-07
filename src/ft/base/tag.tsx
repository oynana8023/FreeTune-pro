import ThemeText from "@ft/base/themeText";
import useColors from "@ft/hooks/useColors";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { StyleProp, StyleSheet, TextStyle, View, ViewStyle } from "react-native";

interface ITagProps {
    tagName: string;
    containerStyle?: StyleProp<ViewStyle>;
    style?: StyleProp<TextStyle>;
    /** 强制显示歌源标签；默认隐藏（用户要求歌源名不主动显示） */
    forceShow?: boolean;
}
export default function Tag(props: ITagProps) {
    const colors = useColors();
    // 歌源名称（如「全网聚合·终极音源」）默认折叠隐藏，不主动显示，
    // 避免列表里每个条目都挂一个标签造成视觉噪音。需要时传 forceShow。
    if (!props.forceShow) {
        return null;
    }
    return (
        <View
            style={[
                styles.tag,
                { backgroundColor: colors.card, borderColor: colors.divider },
                props.containerStyle,
            ]}>
            <ThemeText style={[styles.tagText, props.style]} fontSize="tag">
                {props.tagName}
            </ThemeText>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    tag: {
        height: rpx(32),
        marginLeft: rpx(12),
        paddingHorizontal: rpx(12),
        borderRadius: rpx(24),
        justifyContent: "center",
        alignItems: "center",
        flexShrink: 0,
        borderWidth: 1,
        borderStyle: "solid",
    },
    tagText: {
        textAlignVertical: "center",
    },
    }),
);
