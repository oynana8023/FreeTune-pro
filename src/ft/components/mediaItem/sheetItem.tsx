import ImageBtn from "@ft/base/imageBtn";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { GRID_GUTTER } from "@ft/tokens/uiTokens";
import React from "react";
import { StyleSheet, View } from "react-native";

interface ISheetItemProps {
    pluginHash: string;
    sheetInfo: IMusic.IMusicSheetItemBase;
}

// 固定 12dp：rpx 在横屏按短边缩放，间距会被压到几乎看不见
const marginBottom = GRID_GUTTER;

export default function SheetItem(props: ISheetItemProps) {
    const { sheetInfo, pluginHash } = props ?? {};
    const navigate = useNavigate();
    return (
        <View style={style.imageWrapper}>
            <ImageBtn
                fluid
                style={{
                    marginBottom,
                }}
                uri={sheetInfo?.artwork ?? sheetInfo?.coverImg}
                title={sheetInfo?.title}
                onPress={() => {
                    navigate(ROUTE_PATH.PLUGIN_SHEET_DETAIL, {
                        pluginHash,
                        sheetInfo,
                    });
                }}
            />
        </View>
    );
}
const style = StyleSheet.create({
    imageWrapper: {
        width: "100%",
        justifyContent: "center",
        alignItems: "center",
        // 列宽 = 100%/列数，靠卡片自身内边距制造 gutter：
        // 相邻卡片间距 = GRID_GUTTER，边缘卡片内缩半个 gutter
        paddingHorizontal: GRID_GUTTER / 2,
    },
});
