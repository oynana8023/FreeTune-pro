import ThemeText from "@ft/base/themeText";
import { ImgAsset } from "@ft/tokens/assetsConst";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { StyleProp, StyleSheet, TouchableOpacity, ViewStyle } from "react-native";

import Image from "./image";


interface IImageBtnProps {
    uri?: string;
    title?: string;
    onPress?: () => void;
    style?: StyleProp<ViewStyle>;
    /**
     * 流式布局：宽度撑满父容器（FlashList 列宽），图片用 1:1 宽高比，
     * 标题固定两行高度。用于歌单/榜单网格，避免固定 rpx 宽度与列宽不匹配
     * 导致标题挤在一起、卡片重叠。
     */
    fluid?: boolean;
}
export default function ImageBtn(props: IImageBtnProps) {
    const { onPress, uri, title, style: _style, fluid } = props ?? {};
    return (
        <TouchableOpacity
            activeOpacity={0.5}
            onPress={onPress}
            style={[fluid ? style.wrapperFluid : style.wrapper, _style]}>
            <Image
                style={fluid ? style.imageFluid : style.image}
                uri={uri}
                emptySrc={ImgAsset.albumDefault}
            />
            <ThemeText
                fontSize="subTitle"
                numberOfLines={2}
                ellipsizeMode="tail"
                style={fluid ? style.titleFluid : undefined}>
                {title ?? ""}
            </ThemeText>
        </TouchableOpacity>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    // 固定尺寸（历史用法，保持兼容）
    wrapper: {
        width: rpx(210),
        height: rpx(290),
        flexGrow: 0,
        flexShrink: 0,
    },
    image: {
        width: rpx(210),
        height: rpx(210),
        borderRadius: rpx(12),
        marginBottom: rpx(16),
    },
    // 流式尺寸（网格自适应列宽）
    wrapperFluid: {
        width: "100%",
        alignSelf: "center",
    },
    imageFluid: {
        width: "100%",
        aspectRatio: 1,
        borderRadius: rpx(12),
        marginBottom: rpx(12),
    },
    titleFluid: {
        minHeight: rpx(72),
        lineHeight: rpx(36),
    },
    }),
);
