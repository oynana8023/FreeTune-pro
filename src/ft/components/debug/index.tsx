import VDebug from "@ft/lib/react-native-vdebug";
import React from "react";
import { StyleSheet, View } from "react-native";

import { useAppConfig } from "@/compat/appConfig";

export default function Debug() {
    const showDebug = useAppConfig("debug.devLog");
    return showDebug ? (
        <View style={style.wrapper} pointerEvents="box-none">
            <VDebug />
        </View>
    ) : null;
}

const style = StyleSheet.create({
    wrapper: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: "100%",
        height: "100%",
        zIndex: 999,
    },
});
