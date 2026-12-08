import { GlobalState } from "@ft/utils/stateMapper";
import { useCallback } from "react";

import { IDialogKey, IDialogType } from "./components";

interface IDialogInfo {
    name: IDialogKey | null;
    payload: any;
}

export const dialogInfoStore = new GlobalState<IDialogInfo>({
    name: null,
    payload: null,
});

/**
 * 单槽对话框被替换 / 关闭时补一次「取消」回调。
 *
 * Promise 化的对话框（`utils/confirm.ts` 的 showConfirm）靠 onCancel 拿到 false，
 * 如果被后来的对话框顶掉或直接 hideDialog 掉，回调就永远不会来了，
 * 调用方会停在 await 上。这里在换槽前统一补一发，重复调用由调用方自己幂等。
 */
function cancelCurrent() {
    const current = dialogInfoStore.getValue();
    const onCancel = (current?.payload as { onCancel?: () => void } | undefined)
        ?.onCancel;
    if (typeof onCancel === "function") {
        onCancel();
    }
}

export function showDialog<T extends keyof IDialogType>(
    name: T,
    payload?: Parameters<IDialogType[T]>[0],
) {
    cancelCurrent();
    dialogInfoStore.setValue({
        name,
        payload,
    });
}

export function hideDialog() {
    cancelCurrent();
    dialogInfoStore.setValue({
        name: null,
        payload: null,
    });
}

export default function useDialog() {
    const show = useCallback(
        <T extends keyof IDialogType>(
            name: T,
            payload?: Parameters<IDialogType[T]>[0],
        ) => {
            dialogInfoStore.setValue({
                name,
                payload,
            });
        },
        [],
    );

    const hide = useCallback(() => {
        dialogInfoStore.setValue({
            name: null,
            payload: null,
        });
    }, []);

    return { showDialog: show, hideDialog: hide };
}

export function getCurrentDialog() {
    return dialogInfoStore.getValue();
}
