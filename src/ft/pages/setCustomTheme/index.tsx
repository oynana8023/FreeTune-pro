import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import Button from "@ft/base/textButton";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import { useI18N } from "@ft/i18n";
import globalStyle from "@ft/tokens/globalStyle";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { useNavigation } from "@react-navigation/native";
import React from "react";
import { StyleSheet } from "react-native";

import Body from "./body";

export default function SetCustomTheme() {
    const navigation = useNavigation();
    const { t } = useI18N();

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <AppBar
                withStatusBar
                actionComponent={
                    <Button
                        style={styles.submit}
                        onPress={() => {
                            navigation.goBack();
                        }}
                        fontColor="appBarText">
                        {t("common.done")}
                    </Button>
                }>
                {t("setCustomTheme.customizeBackground")}
            </AppBar>
            <Body />
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    container: {
        width: rpx(750),
    },
    submit: {
        justifyContent: "center",
    },
    }),
);
