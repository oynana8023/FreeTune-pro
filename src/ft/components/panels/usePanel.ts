/**
 * 面板启停入口（旧路径兼容层）。
 *
 * 状态 / 事件 / 函数已下沉到无类型依赖的 `./panelStore`；
 * 这里只做重导出，避免本模块为取面板名类型而反向 import types barrel 成环。
 * 新代码可直接从 `@ft/components/panels/panelStore` 引入。
 */
export { panelInfoStore, showPanel, hidePanel } from './panelStore';

export type { PanelInfo, PanelKey } from './panelTypes';
