import { useI18N } from "@ft/i18n";
import React from "react";

import { hideDialog } from "../useDialog";

import Dialog from "./base";

interface ISimpleDialogProps {
    title: string;
    content: string | JSX.Element;
    okText?: string;
    cancelText?: string;
    onOk?: () => void;
    /** 取消 / 点遮罩 / 返回键关闭时回调：用于把「取消」也回传给调用方（Promise 化场景） */
    onCancel?: () => void;
}
export default function SimpleDialog(props: ISimpleDialogProps) {
    const { title, content, onOk, okText, cancelText, onCancel } = props;

    const { t } = useI18N();

    const actions = onOk
        ? [
            {
                title: cancelText ?? t("common.cancel"),
                type: "normal",
                onPress() {
                    onCancel?.();
                    hideDialog();
                },
            },
            {
                title: okText ?? t("common.confirm"),
                type: "primary",
                onPress() {
                    onOk?.();
                    hideDialog();
                },
            },
        ]
        : ([
            {
                title: okText ?? t("dialog.errorLogKnow"),
                type: "primary",
                onPress() {
                    hideDialog();
                },
            },
        ] as any);

    return (
        <Dialog
            onDismiss={() => {
                // 点遮罩 / 返回键同样算「取消」：Promise 化的调用方要拿到 false，
                // 否则 showConfirm 永远不 resolve，调用方那段代码就停在那里
                onCancel?.();
                hideDialog();
            }}>
            <Dialog.Title withDivider>{title}</Dialog.Title>
            <Dialog.Content needScroll>{content}</Dialog.Content>
            <Dialog.Actions actions={actions} />
        </Dialog>
    );
}
