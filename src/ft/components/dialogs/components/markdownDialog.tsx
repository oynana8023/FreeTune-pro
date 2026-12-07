import i18n, { useI18N } from "@ft/i18n";
import openUrl from "@ft/utils/openUrl";
import rpx, { vh , responsiveStyles } from "@ft/utils/rpx";
import Toast from "@ft/utils/toast";
import React from "react";
import { StyleSheet } from "react-native";

import { Markdown } from "@/components/ui/Markdown";

import { hideDialog } from "../useDialog";

import Dialog from "./base";


interface IMarkdownDialogProps {
    title: string;
    markdownContent: string;
    okText?: string;
}
export default function MarkdownDialog(props: IMarkdownDialogProps) {
    const { title, markdownContent, okText } = props;

    const { t } = useI18N();



    const actions = [
        {
            title: okText ?? t("dialog.errorLogKnow"),
            type: "primary",
            onPress() {
                hideDialog();
            },
        },
    ] as any;

    return (
        <Dialog onDismiss={hideDialog} >
            <Dialog.Title withDivider>{title}</Dialog.Title>
            <Dialog.Content style={[{ height: vh(60), maxHeight: vh(60) }, styles.dialogContent]}>
                <Markdown
                    source={markdownContent}
                    showImages
                    onOpenLink={href => {
                        Toast.warn(i18n.t("dialog.markdownDialog.openExternalLink"), {
                            type: "warn",
                            duration: 3000,
                            actionText: i18n.t("common.open"),
                            onActionClick() {
                                openUrl(href);
                            },
                        });
                    }}
                />
            </Dialog.Content>
            <Dialog.Actions actions={actions} />
        </Dialog>
    );
}


const styles = responsiveStyles(() =>
    StyleSheet.create({
    webView: {
        flex: 1,
        width: "100%",
        height: "100%",
        backgroundColor: "transparent",
    },
    dialogContent: {
        paddingVertical: 0, paddingHorizontal: 0, paddingBottom: rpx(8),
    },
    }),
);
