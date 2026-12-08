/**
 * Promise 化的确认对话框（ft 对话框体系）
 *
 * 【为什么需要】原来走的是遗留 overlay 的 `showConfirmDialog`，而那套 `OverlayHost`
 * 在当前 App 树里**没有挂载**，对话框根本不会出现（悬浮窗权限引导点了没反应）。
 * 这里改用 ft 自己的 SimpleDialog + Promise 包装，行为与旧版一致：
 * 确认返回 true；取消 / 点遮罩 / 返回键返回 false。
 */
import { showDialog } from "@ft/components/dialogs/useDialog";

interface IConfirmOptions {
    title: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
}

export function showConfirm(options: IConfirmOptions): Promise<boolean> {
    return new Promise<boolean>(resolve => {
        let settled = false;
        const settle = (value: boolean) => {
            if (settled) {
                return;
            }
            settled = true;
            resolve(value);
        };
        showDialog("SimpleDialog", {
            title: options.title,
            content: options.message ?? "",
            okText: options.confirmText,
            cancelText: options.cancelText,
            onOk: () => settle(true),
            onCancel: () => settle(false),
        });
    });
}
