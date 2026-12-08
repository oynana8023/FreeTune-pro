import Divider from "@ft/base/divider";
import ThemeText from "@ft/base/themeText";
import i18n from "@ft/i18n";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useCallback, useState } from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { TouchableOpacity } from "react-native-gesture-handler";

interface IPanelHeaderProps {
    title: string;
    cancelText?: string;
    okText?: string;
    onCancel?: () => void;
    /** 允许返回 Promise：提交期间按钮置灰，避免连点重复提交 */
    onOk?: () => void | Promise<unknown>;
    hideButtons?: boolean;
    hideDivider?: boolean;
    style?: StyleProp<ViewStyle>;
    /** 右侧自定义控件（开关等）；提供时替代确认按钮位 */
    renderRight?: () => JSX.Element | null;
}
export default function PanelHeader(props: IPanelHeaderProps) {
    const {
        title,
        cancelText,
        okText,
        onOk,
        onCancel,
        hideButtons,
        hideDivider,
        style,
        renderRight,
    } = props;

    const [pending, setPending] = useState(false);

    const handleOk = useCallback(() => {
        if (pending) {
            return;
        }
        let result: void | Promise<unknown>;
        try {
            result = onOk?.();
        } catch {
            // 同步抛错的面板自己会 toast；这里只保证不冒泡成红屏
            return;
        }
        // 同步的 onOk（如关面板、切开关）不进入 pending；异步的才锁按钮
        if (result && typeof (result as Promise<unknown>).then === "function") {
            setPending(true);
            // 用 then 双分支而不是 finally：finally 会把 rejection 透传成未处理拒绝
            (result as Promise<unknown>).then(
                () => setPending(false),
                () => setPending(false),
            );
        }
    }, [onOk, pending]);

    return (
        <>
            <View style={[styles.header, style]}>
                {hideButtons ? null : (
                    <TouchableOpacity style={styles.button} onPress={onCancel}>
                        <ThemeText fontWeight="medium">
                            {cancelText || i18n.t("common.cancel")}
                        </ThemeText>
                    </TouchableOpacity>
                )}
                <ThemeText
                    style={styles.title}
                    fontWeight="bold"
                    fontSize="title"
                    numberOfLines={1}>
                    {title}
                </ThemeText>
                {renderRight ? (
                    <View style={[styles.button, styles.rightButton]}>
                        {renderRight()}
                    </View>
                ) : hideButtons ? null : (
                    <TouchableOpacity
                        style={[
                            styles.button,
                            styles.rightButton,
                            pending ? styles.buttonPending : null,
                        ]}
                        disabled={pending}
                        onPress={handleOk}>
                        <ThemeText fontWeight="medium" fontColor="primary">
                            {okText || i18n.t("common.confirm")}
                        </ThemeText>
                    </TouchableOpacity>
                )}
            </View>
            {hideDivider ? null : <Divider />}
        </>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    header: {
        width: "100%",
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: rpx(24),
        height: rpx(100),
    },
    button: {
        width: rpx(120),
        height: "100%",
        justifyContent: "center",
    },
    rightButton: {
        alignItems: "flex-end",
    },
    title: {
        flex: 1,
        textAlign: "center",
    },
    buttonPending: {
        opacity: 0.5,
    },
    }),
);
