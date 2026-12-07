import ThemeText from "@ft/base/themeText";
import useColors from "@ft/hooks/useColors";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import {
    ColorValue,
    StyleProp,
    StyleSheet,
    TouchableOpacity,
    View,
    ViewStyle,
} from "react-native";

interface ITypeTagProps {
    title: string;
    selected?: boolean;
    onPress?: () => void;
    backgroundColor?: ColorValue;
    style?: StyleProp<ViewStyle>;
}

export default function TypeTag(props: ITypeTagProps) {
    const {
        title,
        onPress,
        selected = false,
        // backgroundColor,
        style: _style,
    } = props;
    const colors = useColors();
    return (
        <TouchableOpacity onPress={onPress}>
            <View
                style={[
                    style.wrapper,
                    {
                        backgroundColor: colors.card,
                        borderColor: colors.divider,
                    },
                    _style,
                ]}>
                <ThemeText
                    fontSize="subTitle"
                    fontColor={selected ? "primary" : "text"}>
                    {title}
                </ThemeText>
            </View>
        </TouchableOpacity>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        flexGrow: 0,
        paddingHorizontal: rpx(18),
        paddingVertical: rpx(12),
        borderRadius: rpx(36),
        marginHorizontal: rpx(16),
        borderWidth: 1,
        borderStyle: "solid",
    },
    }),
);
