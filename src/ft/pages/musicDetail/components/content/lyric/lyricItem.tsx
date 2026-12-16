import Text from "@ft/base/appText";
import useColors from "@ft/hooks/useColors";
import usePlayerForeground from "@ft/pages/musicDetail/hooks/usePlayerForeground";
import { fontSizeConst } from "@ft/tokens/uiConst";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { memo } from "react";
import { StyleSheet } from "react-native";

interface ILyricItemComponentProps {
    // 行号
    index?: number;
    // 显示
    light?: boolean;
    // 高亮
    highlight?: boolean;
    // 文本
    text?: string;
    // 字体大小
    fontSize?: number;
    // 非当前行透明度（沉浸态更低）
    dimOpacity?: number;

    onLayout?: (index: number, height: number) => void;
}

function LyricItemComponentInner(props: ILyricItemComponentProps) {
    const { light, highlight, text, onLayout, index, fontSize, dimOpacity } =
        props;

    const colors = useColors();
    const fg = usePlayerForeground();

    return (
        <Text
            onLayout={({ nativeEvent }) => {
                if (index !== undefined) {
                    onLayout?.(index, nativeEvent.layout.height);
                }
            }}
            style={[
                lyricStyles.item,
                {
                    fontSize: fontSize || fontSizeConst.content,
                    color: fg.primary,
                    opacity: dimOpacity ?? 0.6,
                },
                highlight
                    ? [
                        lyricStyles.highlightItem,
                        {
                            color: colors.primary,
                        },
                    ]
                    : null,
                light ? lyricStyles.draggingItem : null,
            ]}>
            {text}
        </Text>
    );
}
// 歌词
const LyricItemComponent = memo(
    LyricItemComponentInner,
    (prev, curr) =>
        prev.light === curr.light &&
        prev.highlight === curr.highlight &&
        prev.text === curr.text &&
        prev.index === curr.index &&
        prev.fontSize === curr.fontSize &&
        prev.dimOpacity === curr.dimOpacity,
);

export default LyricItemComponent;

const lyricStyles = responsiveStyles(() =>
    StyleSheet.create({
    highlightItem: {
        opacity: 1,
    },
    item: {
        opacity: 0.6,
        paddingHorizontal: rpx(64),
        paddingVertical: rpx(24),
        width: "100%",
        textAlign: "center",
        textAlignVertical: "center",
    },
    draggingItem: {
        opacity: 0.9,
    },
    }),
);
