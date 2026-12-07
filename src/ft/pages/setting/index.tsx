import AppBar from "@ft/base/appBar";
import ConceptBackground from "@ft/base/conceptBackground";
import HorizontalSafeAreaView from "@ft/base/horizontalSafeAreaView";
import StatusBar from "@ft/base/statusBar";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import React from "react";
import { StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import settingTypes from "./settingTypes";

/**
 * 设置页（暖阳主题）
 *
 * 统一用暖阳顶栏：透明背景让顶部渐变透上来，暖棕文字，
 * 不再用上游那条实色橙条 appBar —— 那和本项目的奶油白 + 杏橙语言割裂。
 */
export default function Setting() {
    const { type } = useParams<"setting">();
    // 深链或未带 type 进入时兜底到基本设置，避免 settingItem 为 undefined 崩溃
    const settingItem = (settingTypes[type] ?? settingTypes.basic)!;

    const { t } = useI18N();
    const palette = useConceptPalette();

    return (
        <SafeAreaView edges={["bottom", "top"]} style={style.wrapper}>
            <ConceptBackground />
            <StatusBar backgroundColor="transparent" />
            {settingItem.showNav === false ? null : (
                <AppBar
                    backgroundColor="transparent"
                    color={palette.text}>
                    {t(settingItem.i18nKey as any)}
                </AppBar>
            )}

            {type === "plugin" ? (
                <settingItem.component />
            ) : (
                <HorizontalSafeAreaView style={style.wrapper}>
                    <settingItem.component />
                </HorizontalSafeAreaView>
            )}
        </SafeAreaView>
    );
}

const style = StyleSheet.create({
    wrapper: {
        width: "100%",
        flex: 1,
    },
});
