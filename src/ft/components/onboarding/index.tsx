/**
 * 首次启动三步引导
 *
 * 之前装完就是一屏「什么都没有」：不知道要先装源、要不要登录、权限在哪开。
 * 这里用一张浮层把这三件事讲清楚，且只出现一次（记住「已看过」）。
 *
 * 三件事的真实入口：
 *  1. 装源 → 设置 → 插件管理（导入扩展包）
 *  2. 登录 → 设置 → 酷狗概念版账号（不登录也能放，只是取不到酷狗的音源）
 *  3. 权限 → 设置 → 权限管理（后台保活 / 通知）
 */
import ThemeText from "@ft/base/themeText";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import Config from "@/compat/appConfig";


const CONFIG_KEY = "appearance.onboardingDone";

/** 是否已经看过引导（配置读不到时按「看过」处理，避免启动即弹） */
export function onboardingDone(): boolean {
    try {
        return Config.getConfig<boolean>(CONFIG_KEY) !== false;
    } catch {
        return true;
    }
}

/** 标记已看过（不再弹） */
export function markOnboardingDone(): void {
    try {
        Config.setConfig(CONFIG_KEY, true);
    } catch {
        // 存不下来也只影响下一次启动
    }
}

interface IStep {
    key: "source" | "login" | "permission";
    title: string;
    desc: string;
}

export default function Onboarding() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();
    const [step, setStep] = useState(0);

    const steps: IStep[] = [
        {
            key: "source",
            title: t("onboarding.step.source.title"),
            desc: t("onboarding.step.source.desc"),
        },
        {
            key: "login",
            title: t("onboarding.step.login.title"),
            desc: t("onboarding.step.login.desc"),
        },
        {
            key: "permission",
            title: t("onboarding.step.permission.title"),
            desc: t("onboarding.step.permission.desc"),
        },
    ];
    const current = steps[step] ?? steps[0]!;
    const isLast = step >= steps.length - 1;

    const goTarget = () => {
        if (current.key === "source") {
            navigate(ROUTE_PATH.SETTING, { type: "plugin" });
        } else if (current.key === "login") {
            navigate(ROUTE_PATH.KUGOU_ACCOUNT);
        } else {
            navigate(ROUTE_PATH.PERMISSIONS);
        }
    };

    const finish = () => {
        markOnboardingDone();
        setStep(-1);
    };

    // setStep(-1) 表示已关闭：组件本身由父级在首帧渲染，关掉就什么都不画
    if (step < 0) {
        return null;
    }

    return (
        <View style={styles.overlay} pointerEvents="auto">
            <View
                style={[
                    styles.card,
                    {
                        backgroundColor: palette.surface,
                        borderColor: palette.accentSoft,
                    },
                ]}>
                <ThemeText fontSize="tag" style={styles.badge}>
                    {t("onboarding.badge", { current: step + 1, total: steps.length })}
                </ThemeText>
                <ThemeText fontSize="title" fontWeight="semibold" style={styles.title}>
                    {current.title}
                </ThemeText>
                <ThemeText fontSize="content" style={styles.desc}>
                    {current.desc}
                </ThemeText>

                <View style={styles.actions}>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={t("onboarding.skip")}
                        onPress={finish}
                        style={({ pressed }) => [
                            styles.ghostBtn,
                            { opacity: pressed ? 0.6 : 1 },
                        ]}>
                        <ThemeText fontSize="content" style={styles.ghostText}>
                            {t("onboarding.skip")}
                        </ThemeText>
                    </Pressable>
                    <Pressable hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={
                            isLast ? t("onboarding.done") : t("onboarding.go")
                        }
                        onPress={() => {
                            if (isLast) {
                                goTarget();
                                finish();
                                return;
                            }
                            goTarget();
                            setStep(step + 1);
                        }}
                        style={({ pressed }) => [
                            styles.primaryBtn,
                            { backgroundColor: palette.accent },
                            { opacity: pressed ? 0.7 : 1 },
                        ]}>
                        <ThemeText
                            fontSize="content"
                            style={[styles.primaryText, { color: palette.onAccent }]}>
                            {isLast ? t("onboarding.done") : t("onboarding.go")}
                        </ThemeText>
                    </Pressable>
                </View>
            </View>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        overlay: {
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            zIndex: 50,
            justifyContent: "center",
            paddingHorizontal: rpx(32),
            backgroundColor: "rgba(30,20,12,0.35)",
        },
        card: {
            borderWidth: 1,
            borderRadius: rpx(28),
            paddingHorizontal: rpx(32),
            paddingVertical: rpx(32),
        },
        badge: {
            opacity: 0.6,
            marginBottom: rpx(12),
        },
        title: {
            marginBottom: rpx(12),
        },
        desc: {
            opacity: 0.82,
            lineHeight: rpx(44),
        },
        actions: {
            flexDirection: "row",
            justifyContent: "flex-end",
            alignItems: "center",
            marginTop: rpx(32),
        },
        ghostBtn: {
            paddingHorizontal: rpx(20),
            paddingVertical: rpx(10),
            marginRight: rpx(16),
        },
        ghostText: {
            opacity: 0.7,
        },
        // 底色与文字色都来自 palette（见 JSX 内联样式），这里只留几何
        primaryBtn: {
            paddingHorizontal: rpx(32),
            paddingVertical: rpx(14),
            borderRadius: rpx(24),
        },
        primaryText: {
            fontWeight: "700",
        },
    }),
);
