import ListItem from "@ft/base/listItem";
import ThemeSwitch from "@ft/base/switch";
import ThemeText from "@ft/base/themeText";
import { useI18N } from "@ft/i18n";
import Theme from "@ft/theme";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { Appearance, StyleSheet, View } from "react-native";

import Config, { useAppConfig } from "@/compat/appConfig";


export default function Mode() {
    const { t } = useI18N();
    const mode = useAppConfig("theme.followSystem") ?? false;
    return (
        <View>
            <ThemeText
                fontSize="subTitle"
                fontWeight="bold"
                style={styles.header}>
                {t("themeSettings.displayStyle")}
            </ThemeText>
            <View style={styles.sectionWrapper}>
                <ListItem withHorizontalPadding>
                    <ListItem.Content>
                        <View style={styles.itemRow}>
                            <ThemeText>{t("themeSettings.followSystemTheme")}</ThemeText>
                            <ThemeSwitch
                                value={mode}
                                onValueChange={e => {
                                    if (e) {
                                        const colorScheme =
                                            Appearance.getColorScheme();
                                        if (colorScheme === "dark") {
                                            Theme.setTheme("p-dark");
                                        } else if (colorScheme === "light") {
                                            Theme.setTheme("p-light");
                                        }
                                    }
                                    Config.setConfig("theme.followSystem", e);
                                }}
                            />
                        </View>
                    </ListItem.Content>
                </ListItem>
            </View>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    header: {
        paddingLeft: rpx(24),
        marginTop: rpx(36),
    },
    sectionWrapper: {
        marginTop: rpx(24),
    },
    itemRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    }),
);
