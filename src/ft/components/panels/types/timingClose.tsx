import Checkbox from "@ft/base/checkbox";
import Divider from "@ft/base/divider";
import ThemeText from "@ft/base/themeText";
import { showDialog } from "@ft/components/dialogs/useDialog";
import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { hapticSuccess, hapticTap } from "@ft/utils/haptics";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import timeformat from "@ft/utils/timeformat";
import Toast from "@ft/utils/toast";
import React from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import { Pressable } from "react-native-gesture-handler";

import { useAppConfig } from "@/compat/appConfig";
import { sleepTimer, useSleepRemainingSeconds, useSleepSchedule } from "@/core/sleepTimer";


const shortCutTimes = [10, 20, 30, 45, 60] as const;
const EXTEND_MINUTES = 10;


function CountDownHeader() {
    const remaining = useSleepRemainingSeconds();
    const { t } = useI18N();

    return (
        <PanelHeader
            hideDivider
            hideButtons
            title={remaining === null
                ? t("sidebar.scheduleClose")
                : t("panel.timingClose.countdown", { time: timeformat(remaining) })}
        />
    );
}


export default function TimingClose() {
    const schedule = useSleepSchedule();
    const remaining = useSleepRemainingSeconds();
    // 走配置订阅而不是命令式读：勾选后必须立刻回显，命令式读不会触发重渲
    const waitForCurrentEnd = useAppConfig<boolean>("sleepTimer.waitForCurrentEnd") ?? true;
    const palette = useConceptPalette();
    const { t } = useI18N();

    const isCountingDown = remaining !== null;
    const isAwaitingEnd = schedule.kind === "awaitingCurrentEnd";
    const isActive = isCountingDown || isAwaitingEnd;

    return (
        <PanelBase
            keyboardAvoidBehavior="none"
            positionMethod='top'
            height={rpx(470)}
            renderBody={() => (
                <>
                    <CountDownHeader />
                    <Divider />
                    <View style={styles.bodyContainer}>
                        {shortCutTimes.map((time, index) => (
                            <TouchableOpacity style={[styles.timeItem, { backgroundColor: palette.accentSoft }]} key={index} activeOpacity={0.6} onPress={() => {
                                hapticTap();
                                sleepTimer.start(time);
                            }}>
                                <ThemeText>{time}</ThemeText>
                            </TouchableOpacity>
                        ))}
                        <TouchableOpacity style={[styles.timeItem, { backgroundColor: palette.accentSoft }]} key='customize' activeOpacity={0.6} onPress={() => {
                            hapticTap();
                            showDialog("SetScheduleCloseTimeDialog", {
                                onOk: (minutes: number) => {
                                    sleepTimer.start(minutes);
                                },
                            });
                        }}>
                            <ThemeText>{t("panel.timingClose.customize")}</ThemeText>
                        </TouchableOpacity>
                    </View>
                    {isAwaitingEnd && (
                        <View style={styles.awaitingRow}>
                            <ThemeText fontColor="textSecondary" fontSize="subTitle">
                                {t("panel.timingClose.awaitingEnd")}
                            </ThemeText>
                        </View>
                    )}
                    <View style={styles.bottomLine}>
                        <Pressable hitSlop={8} style={styles.closeAfterPlayContainer} onPress={() => {
                            hapticTap();
                            sleepTimer.setWaitForCurrentEnd(!waitForCurrentEnd);
                        }}>
                            <Checkbox checked={waitForCurrentEnd} />
                            <ThemeText style={styles.bottomLineText} numberOfLines={2}>{t("panel.timingClose.closeAfterPlay")}</ThemeText>
                        </Pressable>
                        {isActive && (
                            <View style={styles.actionRow}>
                                {isCountingDown && (
                                    <TouchableOpacity style={[styles.extendButton, { borderColor: palette.accent }]} onPress={() => {
                                        const ok = sleepTimer.extend(EXTEND_MINUTES);
                                        if (ok) {
                                            hapticSuccess();
                                        } else {
                                            Toast.warn(t("panel.timingClose.extendLimit"));
                                        }
                                    }}>
                                        <ThemeText style={[styles.extendButtonText, { color: palette.accent }]}>{t("panel.timingClose.extend")}</ThemeText>
                                    </TouchableOpacity>
                                )}
                                <TouchableOpacity style={[styles.cancelButton, { backgroundColor: palette.accent }]} onPress={() => {
                                    hapticTap();
                                    sleepTimer.cancel();
                                }}>
                                    <ThemeText style={[styles.cancelButtonText, { color: palette.onAccent }]}>{t("panel.timingClose.cancelScheduleClose")}</ThemeText>
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                </>
            )}
        />
    );
}


const styles = responsiveStyles(() =>
    StyleSheet.create({
    header: {
        width: rpx(750),
        paddingHorizontal: rpx(24),
        height: rpx(90),
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    bodyContainer: {
        width: "100%",
        height: rpx(160),
        padding: rpx(24),
        gap: rpx(16),
        flexDirection: "row",
    },
    timeItem: {
        flex: 1,
        borderRadius: rpx(20),
        alignItems: "center",
        justifyContent: "center",
    },
    awaitingRow: {
        paddingHorizontal: rpx(24),
        paddingTop: rpx(4),
    },
    bottomLine: {
        width: "100%",
        marginTop: rpx(24),
        height: rpx(64),
        paddingHorizontal: rpx(24),
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
    },
    closeAfterPlayContainer: {
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 1,
        maxWidth: "55%",
    },
    bottomLineText: {
        marginLeft: rpx(12),
    },
    actionRow: {
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 0,
    },
    extendButton: {
        paddingHorizontal: rpx(18),
        paddingVertical: rpx(10),
        borderRadius: rpx(24),
        borderWidth: rpx(2),
        marginRight: rpx(12),
    },
    extendButtonText: {
        fontSize: rpx(24),
    },
    cancelButton: {
        paddingHorizontal: rpx(20),
        paddingVertical: rpx(10),
        borderRadius: rpx(28),
    },
    cancelButtonText: {
        fontSize: rpx(24),
    },
    }),
);
