import ThemeText from "@ft/base/themeText";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { fontSizeConst, fontWeightConst } from "@ft/tokens/uiConst";
import openUrl from "@ft/utils/openUrl";
import Color from "color";
import React, { useState } from "react";
import { GestureResponderEvent, StyleSheet, TextProps } from "react-native";

type ILinkTextProps = TextProps & {
    fontSize?: keyof typeof fontSizeConst;
    fontWeight?: keyof typeof fontWeightConst;
    linkTo?: string;
    onPress?: (event: GestureResponderEvent) => void;
};

export default function LinkText(props: ILinkTextProps) {
    const [isPressed, setIsPressed] = useState(false);
    const palette = useConceptPalette();

    return (
        <ThemeText
            {...props}
            style={[
                style.linkText,
                { color: palette.accent },
                isPressed ? { color: Color(palette.accent).alpha(0.45).toString() } : null,
            ]}
            onPressIn={() => {
                setIsPressed(true);
            }}
            onPress={evt => {
                if (props.onPress) {
                    props.onPress(evt);
                } else {
                    props?.linkTo && openUrl(props.linkTo);
                }
            }}
            onPressOut={() => {
                setIsPressed(false);
            }}>
            {props.children}
        </ThemeText>
    );
}

const style = StyleSheet.create({
    linkText: {
        textDecorationLine: "underline",
    },
});
