/**
 * 厂商归属探测的 player 内部门面：实现已下沉到 utils 叶子（纯注册表 + 前缀探测），
 * 此处再导出供 player 内部与既有 barrel 引用，避免 core 兄弟模块直连。
 */
export {
    getDeclaredVendorPrefixes,
    setDeclaredVendorPrefixes,
    vendorFromId,
    vendorOfItem,
} from '@/utils/vendor';
export type { VendorProbeItem } from '@/utils/vendor';
