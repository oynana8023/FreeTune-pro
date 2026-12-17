/**
 * 旧版本地库 → core 的存量并入（执行部分）
 *
 * 为什么不是「直接往 core 里 addFile」：`addFile` 有两道静默门（下载目录开关、排除目录），
 * 存量用户的设置多半是关的，直接写等于随机丢歌，且写进去的条目指纹未经扫描确认（mtime=0），
 * 下次扫描会被判成「已消失」。走真扫描就没这些问题：元数据、指纹、封面标记都由引擎补齐。
 *
 * 所以流程就是「临时把 legacy 歌曲所在目录纳入扫描 → 扫完 → 恢复用户原设置 → 镜像回 legacy」，
 * 与手动导入共用同一套机制。全程只加不删：失败时 legacy 表原样可用。
 *
 * **分批**：目录多时单批只扫 24 个，扫过的目录落盘记录，下次启动接着扫后面的。
 * 不这样做的话「前 24 个目录之外的歌」会永远留在 legacy 里、再也没有机会并入。
 */
import { StorageKeys } from '@ft/tokens/commonConst';
import { errorLog, trace } from '@ft/utils/log';
import { getStorage, removeStorage, setStorage } from '@ft/utils/storage';
import { atom, getDefaultStore } from 'jotai';

import { localMusic, scanStatusAtom } from '@/core/localMusic';

import { planLegacyMigration } from './legacyMigrationPlan';
import LocalMusicSheet from './localMusicSheet';

/** 全部目录都扫完后写这个旗标，之后永久跳过 */
const COMPLETE_FLAG = 'LocalLibraryMigratedToCore|v1';
/** 已扫过的目录清单（分批用） */
const SCANNED_DIRS_KEY = 'LocalLibraryMigratedToCore|dirs|v1';

/** 单批目录数上限：一次扫太多棵目录树，冷启动体感太差 */
const BATCH_MAX_DIRS = 24;
/** 单目录预估扫描时长（估超时用） */
const PER_DIR_MS = 45_000;
const MIN_TIMEOUT_MS = 90_000;
const MAX_TIMEOUT_MS = 8 * 60 * 1000;

let running = false;

export type MigrationPhase =
    | 'idle'
    | 'scanning'
    | 'pending'
    | 'done'
    | 'failed';

export interface IMigrationState {
    phase: MigrationPhase;
    /** 已扫完的目录数 */
    dirsDone: number;
    /** 还没扫的目录数（>0 说明下次启动会接着来） */
    dirsLeft: number;
    /** 累计并入 core 的曲目数 */
    added: number;
    /** legacy 里解析不出路径、无法迁移的条目数 */
    unresolvable: number;
}

/** 本地音乐页读它来显示进度/重试入口（页面不该自己去猜后台在干什么） */
export const legacyMigrationAtom = atom<IMigrationState>({
    phase: 'idle',
    dirsDone: 0,
    dirsLeft: 0,
    added: 0,
    unresolvable: 0,
});

const patchState = (patch: Partial<IMigrationState>) => {
    const store = getDefaultStore();
    store.set(legacyMigrationAtom, {
        ...store.get(legacyMigrationAtom),
        ...patch,
    });
};

export interface IMigrationResult {
    phase: MigrationPhase;
    added: number;
    dirsDone: number;
    dirsLeft: number;
    unresolvable: number;
}

const idleResult = (): IMigrationResult => ({
    phase: 'idle',
    added: 0,
    dirsDone: 0,
    dirsLeft: 0,
    unresolvable: 0,
});

/**
 * 启动时后台跑一批。**不阻塞启动**：调用方 `void runLegacyMigration()`。
 * 幂等：全部目录扫完才写完成旗标；失败/超时的这一批不记录，下次启动重试。
 */
export async function runLegacyMigration(options?: {
    maxDirs?: number;
    timeoutMs?: number;
}): Promise<IMigrationResult> {
    if (running) {
        return idleResult();
    }
    if (await getStorage<boolean>(COMPLETE_FLAG)) {
        return idleResult();
    }

    running = true;
    try {
        const legacy =
            (await getStorage<IMusic.IMusicItem[]>(
                StorageKeys.LocalMusicSheet,
            )) ?? [];
        const doneDirs = (await getStorage<string[]>(SCANNED_DIRS_KEY)) ?? [];

        if (!legacy.length) {
            await setStorage(COMPLETE_FLAG, true);
            patchState({ phase: 'done', dirsLeft: 0 });
            return { ...idleResult(), phase: 'done' };
        }

        const plan = planLegacyMigration(
            legacy,
            localMusic.getMusicList() as any,
            options?.maxDirs ?? BATCH_MAX_DIRS,
            doneDirs,
        );

        if (!plan.dirs.length) {
            // 没有可扫的目录了：要么两边已一致，要么只剩解析不出路径的条目
            await setStorage(COMPLETE_FLAG, true);
            patchState({
                phase: 'done',
                dirsLeft: 0,
                unresolvable: plan.unresolvable,
            });
            trace(
                'legacyMigration',
                `complete, unresolvable=${plan.unresolvable}`,
            );
            return {
                ...idleResult(),
                phase: 'done',
                unresolvable: plan.unresolvable,
            };
        }

        const timeoutMs =
            options?.timeoutMs ??
            Math.min(
                MAX_TIMEOUT_MS,
                Math.max(MIN_TIMEOUT_MS, plan.dirs.length * PER_DIR_MS),
            );

        patchState({
            phase: 'scanning',
            dirsLeft: plan.dirs.length + plan.remainingDirs,
        });
        trace(
            'legacyMigration',
            `batch of ${plan.dirs.length} dirs (left ${
                plan.remainingDirs
            }), timeout ${Math.round(timeoutMs / 1000)}s`,
        );

        const ok = await scanDirs(plan.dirs, timeoutMs);
        if (!ok) {
            // 这一批不记账：下次启动还会再扫同样的目录，用户手动重试也一样
            patchState({ phase: 'failed' });
            return {
                ...idleResult(),
                phase: 'failed',
                dirsLeft: plan.dirs.length + plan.remainingDirs,
                unresolvable: plan.unresolvable,
            };
        }

        const nextDone = [...doneDirs, ...plan.dirs];
        await setStorage(SCANNED_DIRS_KEY, nextDone);
        // 只并入 core，不再往 legacy 镜像（页面已改读 core，双写到此为止）
        const added = localMusic.getMusicList().length;

        if (plan.remainingDirs > 0) {
            // 还有没扫的目录：不收口，下次启动接着扫
            patchState({
                phase: 'pending',
                dirsDone: nextDone.length,
                dirsLeft: plan.remainingDirs,
                unresolvable: plan.unresolvable,
            });
            trace(
                'legacyMigration',
                `batch done, mirrored ${added}, ${plan.remainingDirs} dirs left`,
            );
            return {
                phase: 'pending',
                added,
                dirsDone: nextDone.length,
                dirsLeft: plan.remainingDirs,
                unresolvable: plan.unresolvable,
            };
        }

        await setStorage(COMPLETE_FLAG, true);
        patchState({
            phase: 'done',
            dirsDone: nextDone.length,
            dirsLeft: 0,
            unresolvable: plan.unresolvable,
        });
        trace('legacyMigration', `all batches done, mirrored ${added}`);
        return {
            phase: 'done',
            added,
            dirsDone: nextDone.length,
            dirsLeft: 0,
            unresolvable: plan.unresolvable,
        };
    } catch (e: unknown) {
        errorLog(
            'legacyMigration failed',
            (e as Error | undefined)?.message ?? String(e),
        );
        patchState({ phase: 'failed' });
        return { ...idleResult(), phase: 'failed' };
    } finally {
        running = false;
    }
}

/** 用户点「继续整理 / 重试」：与启动时同一条路径；失败批不记账所以会重扫 */
export async function retryLegacyMigration(): Promise<IMigrationResult> {
    return runLegacyMigration();
}

/**
 * 临时改扫描范围 → 扫 → 无论成败都恢复原设置。
 * resolve(false) 表示扫描没扫完（取消/失败/超时），调用方据此决定这批要不要记账。
 */
async function scanDirs(dirs: string[], timeoutMs: number): Promise<boolean> {
    const store = getDefaultStore();
    const prev = localMusic.getScanSettings();
    let finished = false;

    return new Promise<boolean>(resolve => {
        let unsub: () => void = () => undefined;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const finish = (ok: boolean) => {
            if (finished) {
                return;
            }
            finished = true;
            if (timer) {
                clearTimeout(timer);
            }
            unsub();
            // 恢复用户原本的扫描范围：并入只是一次性动作，不能把用户的设置改掉
            localMusic.setScanSettings({
                mode: prev.mode,
                includedDirs: prev.includedDirs,
            });
            resolve(ok);
        };

        try {
            localMusic.setScanSettings({ mode: 'custom', includedDirs: dirs });
            // 先订阅再起扫，避免扫得太快（空目录）时漏掉状态回到 idle 的瞬间
            unsub = store.sub(scanStatusAtom, () => {
                const status = store.get(scanStatusAtom);
                if (status === 'completed') {
                    finish(true);
                } else if (status === 'cancelled' || status === 'failed') {
                    finish(false);
                }
            });
            localMusic.startScan();
        } catch (e: unknown) {
            errorLog(
                'legacyMigration scan failed',
                (e as Error | undefined)?.message ?? String(e),
            );
            finish(false);
            return;
        }

        timer = setTimeout(() => {
            try {
                localMusic.cancelScan();
            } catch {
                // 取消失败也不影响后续：这一批不记账，下次启动重试
            }
            finish(false);
        }, timeoutMs);
    });
}

export type PurgeBlockReason = 'notMigrated' | 'emptyCore';

export interface IPurgePreview {
    /** 能否清理（false 时 reason 给出原因） */
    ok: boolean;
    reason?: PurgeBlockReason;
    /** core 里当前有多少首（清理后本地音乐页剩下的就是这些） */
    coreCount: number;
    /** 本次会丢掉的 legacy 条目数 */
    legacyCount: number;
    /** 用户关掉了「下载计入本地库」：那批下载的歌清理后重扫也回不来，需要一句明确提示 */
    downloadExcluded: boolean;
}

/**
 * 删除前的预演：只读数，不动任何东西。设置页点「清理旧版索引」先看这个结果再决定。
 * 硬性前置：迁移必须已经跑完（否则等于把还没搬完的货连仓库一起烧掉）。
 */
export async function previewLegacyPurge(): Promise<IPurgePreview> {
    const legacy =
        (await getStorage<IMusic.IMusicItem[]>(StorageKeys.LocalMusicSheet)) ??
        [];
    const coreCount = localMusic.getMusicList().length;
    const migrated = !!(await getStorage<boolean>(COMPLETE_FLAG));
    const downloadExcluded =
        localMusic.getScanSettings().includeDownloadDir === false;
    const base = {
        coreCount,
        legacyCount: legacy.length,
        downloadExcluded,
    };
    if (!migrated) {
        return { ok: false, reason: 'notMigrated', ...base };
    }
    if (coreCount === 0) {
        return { ok: false, reason: 'emptyCore', ...base };
    }
    return { ok: true, ...base };
}

/**
 * 真正删掉 legacy 那份持久化副本（不可逆）。
 *
 * 删掉的只是「索引」：磁盘上的音频文件一个都不动，重扫会按 MD5(路径) 重建出同样的身份，
 * 收藏/歌词关联/播放统计都能重新对上。唯一例外是用户关掉了「下载计入本地库」——
 * 那批私有目录里的下载重扫不会纳入，必须在 UI 上先讲清楚。
 */
export async function purgeLegacyStorage(): Promise<{
    ok: boolean;
    reason?: PurgeBlockReason;
}> {
    const preview = await previewLegacyPurge();
    if (!preview.ok) {
        return { ok: false, reason: preview.reason };
    }
    // 内存里的 legacy 表同步清空，避免本次会话里还有页面读到旧数据
    LocalMusicSheet.updateMusicList([]);
    await removeStorage(StorageKeys.LocalMusicSheet);
    await setStorage(COMPLETE_FLAG, true);
    await setStorage(SCANNED_DIRS_KEY, []);
    patchState({ phase: 'done', dirsDone: 0, dirsLeft: 0 });
    trace('legacyMigration', 'legacy storage purged');
    return { ok: true };
}

/** 测试/排障用：清掉旗标与目录清单，让下次启动从头算一遍 */
export async function resetLegacyMigration(): Promise<void> {
    await setStorage(COMPLETE_FLAG, false);
    await setStorage(SCANNED_DIRS_KEY, []);
    patchState({
        phase: 'idle',
        dirsDone: 0,
        dirsLeft: 0,
        added: 0,
        unresolvable: 0,
    });
}
