
import Divider from "@ft/base/divider";
import ThemeText from "@ft/base/themeText";
import useOrientation from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import DeviceInfo from "react-native-device-info";

/**
 * 关于页
 *
 * 只交代本应用是什么、版本号、许可协议与反馈入口；
 * 不展示任何第三方作者身份、社交账号或推广渠道。
 */
export default function AboutSetting() {
    const { t } = useI18N();
    const orientation = useOrientation();
    const navigate = useNavigate();

    return (
        <View
            style={[
                style.wrapper,
                orientation === "horizontal" ? style.row : null,
            ]}>
            <View
                style={[
                    style.header,
                    orientation === "horizontal" ? style.horizontalSize : null,
                ]}>
                <ThemeText fontSize="appbar" fontWeight="bold">
                    FreeTune
                </ThemeText>
                <ThemeText style={style.margin}>
                    {t("about.version", { version: DeviceInfo.getVersion() })}
                </ThemeText>
                <ThemeText
                    style={style.margin}
                    onPress={() => {
                        Toast.success(
                            `${t("checkUpdate.error.latestVersion")}（v${DeviceInfo.getVersion()}）`,
                        );
                    }}>
                    {t("sidebar.checkUpdate")}
                </ThemeText>
            </View>
            <ScrollView
                contentContainerStyle={style.scrollViewContainer}
                style={style.scrollView}>
                <ThemeText fontSize="title">
                    {t("about.title")}
                </ThemeText>
                <ThemeText style={style.content}>
                    {t("about.intro")}
                </ThemeText>
                <ThemeText style={style.content}>
                    <ThemeText fontWeight="bold">
                        {t("about.upstreamTitle")}：MusicFree
                    </ThemeText>
                    {"\n"}
                    {t("about.upstreamBody")}
                </ThemeText>

                <ThemeText
                    style={style.content}
                    onPress={() => navigate(ROUTE_PATH.ERROR_LOG)}>
                    {t("errorLog.title")}
                </ThemeText>

                <ThemeText
                    style={style.content}
                    onPress={() =>
                        void Linking.openURL(
                            "https://github.com/oynana8023/FreeTune-pro/issues/new/choose",
                        )
                    }>
                    {t("about.feedback")}
                </ThemeText>

                <ThemeText
                    style={style.content}
                    onPress={() =>
                        void Linking.openURL(
                            "https://github.com/oynana8023/FreeTune-pro/releases",
                        )
                    }>
                    {t("about.changelog")}
                </ThemeText>

                <Divider style={style.content} />

                <ThemeText style={style.content}>
                    {t("about.licensePrefix")}

                    {t("about.licenseName")}
                    {t("about.licenseSuffix")}
                </ThemeText>
                <ThemeText style={style.content}>
                    {t("about.licenseItem1")}
                </ThemeText>
                <ThemeText style={style.content}>
                    {t("about.licenseItem2")}
                </ThemeText>
                <ThemeText style={style.content}>
                    {t("about.licenseItem3")}
                </ThemeText>

                <Divider style={style.content} />

                <ThemeText style={style.content}>
                    {t("about.pluginPrefix")}
                    <ThemeText fontWeight="bold">
                        {t("about.pluginBold")}
                    </ThemeText>
                    {t("about.pluginSuffix")}
                </ThemeText>
                <ThemeText style={style.content}>
                    {t("about.noContent")}
                </ThemeText>

                <ThemeText style={style.content}>by FreeTune</ThemeText>
            </ScrollView>
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: "100%",
        flex: 1,
    },
    row: {
        flexDirection: "row",
    },
    header: {
        width: "100%",
        height: rpx(400),
        justifyContent: "center",
        alignItems: "center",
    },
    horizontalSize: {
        width: rpx(600),
        height: "100%",
    },
    margin: {
        marginTop: rpx(24),
    },
    content: {
        marginTop: rpx(24),
        lineHeight: rpx(48),
    },
    scrollView: {
        flex: 1,
        paddingHorizontal: rpx(24),
        paddingVertical: rpx(48),
    },
    scrollViewContainer: {
        paddingBottom: rpx(96),
    },
    }),
);
