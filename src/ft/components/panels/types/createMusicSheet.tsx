import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { APP_FONT_FAMILY } from "@ft/tokens/font";
import { fontSizeConst } from "@ft/tokens/uiConst";
import { errorLog } from "@ft/utils/log";
import rpx, { vmax , responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React, { useState } from "react";
import { StyleSheet } from "react-native";
import { TextInput } from "react-native-gesture-handler";

import MusicSheet from "@/compat/musicSheet";

import { hidePanel } from "../usePanel";


interface ICreateMusicSheetProps {
    defaultName?: string;
    onSheetCreated?: (sheetId: string) => void;
    onCancel?: () => void;
}

export default function CreateMusicSheet(props: ICreateMusicSheetProps) {
    const { t } = useI18N();

    const { onSheetCreated, onCancel, defaultName = t("panel.createMusicSheet.title") } = props;

    const [input, setInput] = useState("");
    // 提交中禁止再次点击「确认」：addSheet 是异步的，连点会建出两个同名歌单
    const [submitting, setSubmitting] = useState(false);
    const palette = useConceptPalette();

    return (
        <PanelBase
            height={vmax(46)}
            keyboardAvoidBehavior="height"
            renderBody={() => (
                <>
                    <PanelHeader
                        title={t("panel.createMusicSheet.title")}
                        onCancel={() => {
                            onCancel ? onCancel() : hidePanel();
                        }}
                        onOk={async () => {
                            if (submitting) {
                                return;
                            }
                            setSubmitting(true);
                            try {
                                const sheetId = await MusicSheet.addSheet(
                                    input || defaultName,
                                );
                                onSheetCreated?.(sheetId);
                                hidePanel();
                            } catch (e) {
                                // 存储写入失败（磁盘满 / MMKV 异常）时给一次提示，
                                // 不静默关闭面板，否则用户以为歌单建好了
                                Toast.warn(t("panel.createMusicSheet.fail"));
                                errorLog("新建歌单失败", e);
                            } finally {
                                setSubmitting(false);
                            }
                        }}
                    />
                    <TextInput
                        value={input}
                        onChangeText={_ => {
                            setInput(_);
                        }}
                        autoFocus
                        accessible
                        accessibilityLabel={t("panel.createMusicSheet.inputLabel")}
                        accessibilityHint={t("panel.createMusicSheet.title")}
                        style={[
                            style.input,
                            {
                                color: palette.text,
                                backgroundColor: palette.surfaceMuted,
                                borderColor: palette.divider,
                                fontFamily: APP_FONT_FAMILY,
                            },
                        ]}
                        placeholderTextColor={palette.textTertiary}
                        placeholder={defaultName}
                        maxLength={200}
                    />
                </>
            )}
        />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        width: rpx(750),
    },
    operations: {
        width: rpx(750),
        paddingHorizontal: rpx(24),
        flexDirection: "row",
        height: rpx(100),
        alignItems: "center",
        justifyContent: "space-between",
    },
    input: {
        margin: rpx(24),
        borderRadius: rpx(12),
        fontSize: fontSizeConst.content,
        lineHeight: fontSizeConst.content * 1.5,
        padding: rpx(12),
    },
    }),
);
