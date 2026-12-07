/**
 * 响应式判据（DP）—— 全项目唯一阈值来源
 *
 * 这里集中回答三个**互相独立**的问题，任何一处阈值调整只改本文件：
 * 1. 窗口有多宽（宽度档）：compact < 600 ≤ medium < 840 ≤ expanded。
 *    由 `@ft/hooks/useOrientation` 的 useBreakpoint / useOrientation 消费。
 * 2. 要不要上「桌面式」外壳（常驻侧栏 + 瞬时切页）：窗口**宽度** ≥ desktopShellMinWidth。
 *    由 DesktopShell 与 useIsWideLayout 共用，两者必须同源，否则会出现
 *    「侧栏已经出现、页面还按手机排版」的错位。
 * 3. 窗口够不够高（矮窗）：高度 < compactHeight 时 chrome 换矮档、内容列不再限宽。
 *    由 `@/hooks/useCompactHeight` 消费。
 *
 * 注意 tabletMinEdge 用**最小边**而非宽度：手机横屏（915 × 412）最小边 412 仍算手机，
 * 「手机体验与今天一致」是本 App 平板适配的不变量。
 */
export const breakpoints = {
    /** 宽度档：compact 上界（< 此值为 compact） */
    compactMax: 600,
    /** 宽度档：medium 上界（≥ 此值为 expanded） */
    mediumMax: 840,
    /** 窗口最小边 ≥ 此进平板（折叠屏展开 / 平板 / 平板分屏一半） */
    tabletMinEdge: 600,
    /**
     * 窗口高 < 此进「矮窗」档（等价于 Android window size class 的 height COMPACT）
     *
     * 与 tabletMinEdge 是**互不相干的两问**：前者问「有多宽、能不能分栏」，后者问
     * 「有多高、chrome 还付得起吗」。手机横屏（780 × 360）两问的答案相反——
     * 按最小边它是 phone，但它的宽其实比平板竖屏还富裕、高却只有竖屏的一半。
     * 只用一个判据时，横屏拿到的就是「竖屏布局被横过来」。
     */
    compactHeight: 480,
    /**
     * 启用桌面式外壳的最小窗口**宽度**（dp）
     *
     * 比 compactMax 高：600~720 之间仍是"居中单栏 + 大留白"，不硬塞侧栏，
     * 避免在横屏手机上把内容挤成一条缝。DesktopShell 与 useIsWideLayout 共用此值。
     */
    desktopShellMinWidth: 720,
} as const;
