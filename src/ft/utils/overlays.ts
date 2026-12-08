/**
 * 关闭所有阻断层（面板 + 对话框）
 *
 * 深链 / 外部入口跳转前要清场，否则新页面会被上一层遮罩挡住。
 * 原来调的是遗留 overlay 的 `closeBlockingOverlays`，但那套宿主没有挂载；
 * 现在直接操作 ft 的两套 store。
 */
import { hideDialog } from "@ft/components/dialogs/useDialog";
import { hidePanel } from "@ft/components/panels/usePanel";

export function closeAllOverlays(): void {
    hidePanel();
    hideDialog();
}
