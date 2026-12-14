import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { StyleSheet } from "react-native";
import { ScrollView } from "react-native-gesture-handler";

import Background from "./background";
import FontSizeSetting from "./fontSize";
import Mode from "./mode";


export default function ThemeSetting() {
    return (
        <ScrollView style={style.wrapper}>
            <Mode />
            <FontSizeSetting />
            <Background />
        </ScrollView>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        marginVertical: rpx(24),
    },
    }),
);
