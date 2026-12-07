/**
 * 启动守卫：首帧前完成引擎装配（上游 bootstrap），随后在后台接线我们的业务层。
 *
 * 上游 index.js 已调用过一次 `@/app/bootstrap`；这里的调用是幂等的兜底，
 * 保证「任何入口方式（热重载 / 直接从 App 挂载）」都能拿到已装配的容器。
 */
import { useEffect, type ReactNode } from "react";

import { bootstrap as bootstrapEngine } from "@/app/bootstrap";

import { bootstrapFreeTune } from "./bootstrap";

let engineStarted = false;

export function BootstrapGuard({ children }: { children: ReactNode }) {
    useEffect(() => {
        if (engineStarted) {
            return;
        }
        engineStarted = true;
        void bootstrapEngine()
            .then(() => bootstrapFreeTune())
            .catch(() => {
                // 引擎启动失败由错误处理链路接管；此处不阻断首屏
            });
    }, []);

    return <>{children}</>;
}
