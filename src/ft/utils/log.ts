/**
 * FreeTune 日志门面（重写版）
 *
 * 原实现依赖 react-native-logs 的文件 transport，等价于"往固定文件 append 一行 JSON"。
 * 这里直接用 @dr.pogodin/react-native-fs 落盘，少两个依赖，文件格式与旧版一致
 * （error-log-{d}-{m}-{y}.log / trace-log.log），设置页的"错误日志查看"照常可用。
 */
import * as RNFS from '@dr.pogodin/react-native-fs';
import { addLog } from '@ft/lib/react-native-vdebug/src/log';
import pathConst from '@ft/tokens/pathConst';

import Config from '@/compat/appConfig';

/** 诊断开关：1.0.3.13-dbg 打开，正式包请改回 false */
const DIAG_LOG = false;

function stamp(): string {
    const d = new Date();
    return `[${d.toLocaleString()}]`;
}

function todayFileName(prefix: string): string {
    const d = new Date();
    return `${prefix}-${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}.log`;
}

async function appendLine(fileName: string, payload: unknown) {
    try {
        const dir = pathConst.logPath;
        if (!(await RNFS.exists(dir))) {
            await RNFS.mkdir(dir);
        }
        const line = `${stamp()} ${JSON.stringify(payload)}\n`;
        await RNFS.appendFile(`${dir}${fileName}`, line, 'utf8');
    } catch {
        // 日志失败不能影响主流程
    }
}

export function trace(desc: string, message?: unknown, level: 'info' | 'error' = 'info') {
    if (__DEV__ || DIAG_LOG) {
        console.log('[trace]', desc, message ?? '');
    }
    if (Config.getConfig<boolean>('debug.traceLog')) {
        void appendLine('trace-log.log', { level, desc, message });
    }
}

export function errorLog(desc: string, message: unknown) {
    if (__DEV__ || DIAG_LOG) {
        console.log('[error]', desc, message);
    }
    if (Config.getConfig<boolean>('debug.errorLog')) {
        void appendLine(todayFileName('error-log'), { desc, message });
        trace(desc, message, 'error');
    }
}

export function devLog(method: 'log' | 'error' | 'warn' | 'info', ...args: unknown[]) {
    if (Config.getConfig<boolean>('debug.devLog')) {
        addLog(method, args);
    }
}

export async function clearLog(): Promise<void> {
    try {
        const files = await RNFS.readDir(pathConst.logPath);
        await Promise.all(
            files.map(async file => {
                if (file.isFile()) {
                    try {
                        await RNFS.unlink(file.path);
                    } catch {
                        // 已删除则忽略
                    }
                }
            }),
        );
    } catch {
        // 目录不存在等同无日志
    }
}

export async function getErrorLogContent(): Promise<string> {
    try {
        const dir = pathConst.logPath;
        const today = new Date();
        const yesterday = new Date();
        yesterday.setDate(today.getDate() - 1);

        const nameOf = (d: Date) => `-${d.getDate()}-${d.getMonth() + 1}-${d.getFullYear()}.log`;
        const files = await RNFS.readDir(dir);

        let content = '';
        for (const suffix of [nameOf(yesterday), nameOf(today)]) {
            const hit = files.find(f => f.isFile() && f.path.endsWith(suffix));
            if (hit) content += await RNFS.readFile(hit.path, 'utf8');
        }
        return content;
    } catch {
        return '';
    }
}

/**
 * 诊断用：无条件把 JS 崩溃堆栈写入 crash.txt（与原生 CrashCatcher 同一文件）。
 * 由 bootstrap 的全局 ErrorUtils handler 调用，使 JS 层致命错误也能在下次启动的
 * 原生对话框里显示。
 */
export function writeCrashLog(err: unknown) {
    try {
        const e = err as { stack?: string; message?: string } | null;
        const stack = typeof e?.stack === 'string' ? e.stack : `${e?.message ?? e}`;
        const line = `[JS ${new Date().toISOString()}] ${stack}\n`;
        RNFS.appendFile(`${pathConst.basePath}crash.txt`, line, 'utf8').catch(() => undefined);
    } catch {
        // 崩溃路径里再抛异常没有意义
    }
}
