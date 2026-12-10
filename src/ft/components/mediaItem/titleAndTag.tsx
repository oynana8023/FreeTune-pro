import Tag from "@ft/base/tag";
import ThemeText from "@ft/base/themeText";
import { CustomizedColors } from "@ft/hooks/useColors";
import React from "react";
import { StyleSheet, View } from "react-native";

interface ITitleAndTagProps {
    title: string;
    titleFontColor?: keyof CustomizedColors
    tag?: string;
}
export default function TitleAndTag(props: ITitleAndTagProps) {
    const { title, tag, titleFontColor } = props;
    return (
        <View style={styles.container}>
            <ThemeText
                fontColor={titleFontColor}
                numberOfLines={1}
                // 行高是固定的，折行会撑破列表行；长标题改为轻微缩字号完整显示，优于直接省略
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={styles.title}>
                {title}
            </ThemeText>
            {tag ? <Tag tagName={tag} /> : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    title: {
        flex: 1,
    },
});
