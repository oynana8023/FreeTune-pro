import PersistStatus from "@ft/utils/persistStatus";
import { atom } from "jotai";


/**
 * 桌面侧栏「折叠」状态（持久化）。
 * - false：展开态，显示完整文字导航（发现音乐 / 排行榜 / 设置…）
 * - true ：折叠态，只显示图标，侧栏收窄，给内容区让出空间
 *
 * 用 PersistStatus 落盘，重启 App 保留用户上次选择。
 */
const SIDEBAR_COLLAPSED_KEY = "ui.desktopSidebarCollapsed";

export const sidebarCollapsedAtom = atom<boolean>(
    PersistStatus.get(SIDEBAR_COLLAPSED_KEY) === true,
);

export function setSidebarCollapsed(collapsed: boolean) {
    PersistStatus.set(SIDEBAR_COLLAPSED_KEY, collapsed);
}
