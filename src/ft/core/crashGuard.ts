/**
 * 异常退出检测（P-0）
 *
 * 只做一件事：判断"上一次会话是不是正常结束的"。
 * - 启动时写 active=true
 * - 切后台/主动退出时写 active=false
 * - 下次启动如果读到 active=true，说明上次是闪退/被杀，提示用户去「运行日志」导出异常记录
 *
 * 为什么不用 try/catch 或 onExit：进程被系统杀死时没有任何 JS 回调，
 * 只能靠这种"标记没来得及清除"的方式判断。
 */
import Toast from "@ft/utils/toast";

import { getObject, getOrCreateMMKV, setObject } from "@/infra/storage";

const KEY = "diag.sessionMarker.v1";
const STORE = getOrCreateMMKV("freetune_diag");

interface SessionMarker {
    active: boolean;
    at: number;
}

/** 启动时调用：返回上次会话是否异常结束 */
export function beginSession(): { abnormal: boolean; at?: number } {
    const prev = getObject<SessionMarker>(STORE, KEY);
    setObject(STORE, KEY, { active: true, at: Date.now() } satisfies SessionMarker);
    return {
        abnormal: !!prev?.active,
        at: prev?.at,
    };
}

/** 正常离开时调用（切后台 / 主动退出） */
export function endSession(): void {
    setObject(STORE, KEY, { active: false, at: Date.now() } satisfies SessionMarker);
}

/** 启动时提示一次；同一进程内不重复弹 */
let warned = false;
export function warnIfAbnormal(abnormal: boolean): void {
    if (!abnormal || warned) return;
    warned = true;
    // 延迟一帧，避免和首屏渲染抢资源
    setTimeout(() => {
        try {
            Toast.warn("上次没有正常退出，可能在「运行日志」里留有异常记录");
        } catch {
            // 提示失败不影响启动
        }
    }, 600);
}
