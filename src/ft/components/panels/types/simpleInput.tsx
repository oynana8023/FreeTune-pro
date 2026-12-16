
import ThemeText from "@ft/base/themeText";
import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { useI18N } from "@ft/i18n";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { APP_FONT_FAMILY } from "@ft/tokens/font";
import { fontSizeConst } from "@ft/tokens/uiConst";
import rpx, { vmax , responsiveStyles } from "@ft/utils/rpx";
import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { ScrollView, TextInput } from "react-native-gesture-handler";

import { hidePanel } from "../usePanel";

interface ISimpleInputProps {
    title?: string;
    onOk: (text: string, closePanel: () => void) => void | Promise<void>;
    hints?: string[];
    onCancel?: () => void;
    maxLength?: number;
    placeholder?: string;
    autoFocus?: boolean;
}

export default function SimpleInput(props: ISimpleInputProps) {
    const { t } = useI18N();
    const {
        onOk,
        onCancel,
        placeholder,
        maxLength = 80,
        hints,
        title,
        autoFocus = true,
    } = props;

    const [input, setInput] = useState("");
    const palette = useConceptPalette();

    // 键盘弹起时 PanelBase 会把面板抬到键盘上方并限高，这里只负责「没键盘时」的舒展高度。
    // 34vmax 时代输入框 + 提示条挤在一起，像一张贴纸；统一抬到 46vmax 起。
    const panelHeight = hints && hints.length ? vmax(66) : vmax(46);

    return (
        <PanelBase
            keyboardAvoidBehavior="height"
            height={panelHeight}
            renderBody={() => (
                <>
                    <PanelHeader
                        title={title || ""}
                        onCancel={() => {
                            onCancel?.();
                            hidePanel();
                        }}
                        onOk={() => {
                            // 调用方可能传入 async 回调；用 void 消费其 Promise，
                            // 内部错误由各调用方自行 Toast，这里只需避免未处理拒绝落到全局。
                            Promise.resolve(onOk(input, hidePanel)).catch(
                                () => undefined,
                            );
                        }}
                    />

                    <TextInput
                        value={input}
                        accessible
                        autoFocus={autoFocus}
                        accessibilityLabel={t("panel.simpleInput.inputLabel")}
                        accessibilityHint={placeholder}
                        onChangeText={_ => {
                            setInput(_);
                        }}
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
                        placeholder={placeholder ?? ""}
                        maxLength={maxLength}
                    />
                    <ScrollView
                        style={style.hintsScroll}
                        contentContainerStyle={style.hintsScrollContent}>
                        {hints?.length ? (
                            <View style={style.hints}>
                                {hints.map((_, index) => (
                                    <ThemeText
                                        key={`hint-index-${index}`}
                                        style={style.hintLine}
                                        fontSize="subTitle"
                                        fontColor="textSecondary">
                                        ￮ {_}
                                    </ThemeText>
                                ))}
                            </View>
                        ) : null}
                    </ScrollView>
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
    opeartions: {
        width: rpx(750),
        paddingHorizontal: rpx(24),
        flexDirection: "row",
        height: rpx(100),
        alignItems: "center",
        justifyContent: "space-between",
    },
    input: {
        marginHorizontal: rpx(24),
        marginTop: rpx(12),
        marginBottom: rpx(8),
        minHeight: rpx(88),
        borderRadius: rpx(20),
        borderWidth: StyleSheet.hairlineWidth,
        fontSize: fontSizeConst.content,
        lineHeight: fontSizeConst.content * 1.5,
        paddingHorizontal: rpx(20),
        paddingVertical: rpx(16),
    },
    hintsScroll: {
        flex: 1,
        marginTop: rpx(8),
    },
    hintsScrollContent: {
        paddingBottom: rpx(24),
    },
    hints: {
        paddingHorizontal: rpx(28),
    },
    hintLine: {
        marginBottom: rpx(18),
        lineHeight: rpx(40),
    },
    }),
);
