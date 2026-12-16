import Loading from "@ft/base/loading";
import { useOnMounted } from "@ft/hooks/useMounted";
import { useI18N } from "@ft/i18n";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { atom, useAtomValue, type Atom } from "jotai";
import React, { useEffect } from "react";
import { StyleSheet } from "react-native";

import { hideDialog } from "../useDialog";

import Dialog from "./base";


/** 没有进度源时的空 atom，保证 hook 调用次数稳定 */
const EMPTY_PROGRESS_ATOM = atom<string | null>(null);

interface ILoadingDialogProps<T extends any = any> {
    promise?: Promise<T>;
    task?: () => Promise<T>;
    title: string;
    loadingText?: string;
    /** 可选进度文案 atom：由任务侧实时写入，如「读取标签 25/500」 */
    progressAtom?: Atom<string | null>;
    onResolve?: (data: T, hideDialog: () => void) => void;
    onReject?: (reason: unknown, hideDialog: () => void) => void;
    onCancel?: (hideDialog: () => void) => void;
}
export default function LoadingDialog(props: ILoadingDialogProps) {
    const {
        title,
        loadingText,
        onResolve,
        onReject,
        promise,
        task,
        onCancel,
        progressAtom,
    } = props;

    const { t } = useI18N();
    const { onMounted } = useOnMounted();
    const progressText = useAtomValue(progressAtom ?? EMPTY_PROGRESS_ATOM);

    // 任务只在弹窗挂载时发起一次；回调通过 onMounted 守卫避免卸载后执行
    useEffect(() => {
        const _promise = promise || task?.();
        _promise
            ?.then(data => {
                // 用户已取消/弹窗已卸载时不再回调，避免取消后仍触发成功逻辑
                if (onMounted()) {
                    onResolve?.(data, hideDialog);
                }
            })
            .catch(e => {
                if (onMounted()) {
                    onReject?.(e, hideDialog);
                }
            });
        // 任务仅挂载时发起一次，promise/task/回调变化不应重复执行
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <Dialog onDismiss={hideDialog}>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Content style={style.content}>
                <Loading
                    text={
                        progressText || loadingText || t("common.loading")
                    }
                />
            </Dialog.Content>
            <Dialog.Actions
                actions={[
                    {
                        title: t("common.cancel"),
                        onPress() {
                            // 未传 onCancel 时也要能关闭，避免"取消"成为死按钮
                            if (typeof onCancel === "function") {
                                try {
                                    onCancel(hideDialog);
                                } catch (error) {
                                    console.warn(
                                        "[dialog] onCancel 抛错，已忽略",
                                        error,
                                    );
                                }
                            } else {
                                hideDialog();
                            }
                        },
                    },
                ]}
            />
        </Dialog>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    content: {
        height: rpx(280),
    },
    cancelBtn: {
        marginRight: rpx(12),
        marginBottom: rpx(4),
    },
    }),
);
