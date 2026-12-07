import Text from "@ft/base/appText";
import i18n from "@ft/i18n";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { StyleSheet, View } from "react-native";

export default function DefaultResults() {
    return (
        <View style={style.wrapper}>
            <Text>{i18n.t("searchPage.comingSoon")}</Text>
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: rpx(750),
    },
    }),
);
