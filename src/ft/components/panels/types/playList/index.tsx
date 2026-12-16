import React from "react";

import Wall from "./wall";

/**
 * 播放列表面板入口
 *
 * 0.1.13 起从「底部弹层 + 列表行」换成全屏唱片墙（Cover Flow）：
 * 竖屏上下翻、横屏左右翻，轴与档位由 coverFlow/metrics 统一推导。
 * 旧的 Header/Body 两个文件保留，作为唱片墙布局出问题时的兜底实现。
 */
export default function () {
    return <Wall />;
}
