/** 送不出去时的兜底：把用户带到「权限与保活体检」页，那里有逐项按钮和图文步骤 */
import { navigateTo, ROUTE_PATH } from '@ft/router';

export function openChecklistPage(): void {
    navigateTo(ROUTE_PATH.PERMISSIONS);
}
