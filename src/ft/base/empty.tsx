import ThemeText from "@ft/base/themeText";
import { useI18N } from "@ft/i18n";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { StyleSheet, View } from "react-native";

interface IEmptyProps {
    content?: string;
}
export default function Empty(props: IEmptyProps) {
    const { t } = useI18N();

    return (
        <View style={style.wrapper}>
            <ThemeText fontSize="title">
                {props?.content ?? t("common.emptyList")}
            </ThemeText>
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        flex: 1,
        minHeight: rpx(300),
        justifyContent: "center",
        alignItems: "center",
    },
    }),
);
