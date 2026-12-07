import useColors from "@ft/hooks/useColors";
import React from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";

interface IDividerProps {
    vertical?: boolean;
    style?: StyleProp<ViewStyle>;
}
export default function Divider(props: IDividerProps) {
    const { vertical, style } = props;
    const colors = useColors();

    return (
        <View
            style={[
                vertical ? css.dividerVertical : css.divider,
                {
                    backgroundColor:
                        colors.divider ?? "rgba(150,105,70,0.12)",
                },
                style,
            ]}
        />
    );
}

const css = StyleSheet.create({
    divider: {
        width: "100%",
        height: 1,
    },
    dividerVertical: {
        height: "100%",
        width: 1,
    },
});
