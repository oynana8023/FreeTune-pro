import { exists } from "@dr.pogodin/react-native-fs";
import { toLegacyItems } from "@ft/core/legacyItem";
import i18n from "@ft/i18n";
import { StorageKeys } from "@ft/tokens/commonConst";
import { getLocalPath, isSameMediaItem } from "@ft/utils/mediaUtils";
import StateMapper from "@ft/utils/stateMapper";
import { getStorage, setStorage } from "@ft/utils/storage";
import { atom, getDefaultStore } from "jotai";
import { nanoid } from "nanoid";
import { useEffect, useState } from "react";

import { localMusic } from "@/core/localMusic";
import { libraryAtom , scanStatusAtom } from "@/core/localMusic/store";

let localSheet: IMusic.IMusicItem[] = [];

/** 本地音乐导入进度（供 LoadingDialog 实时展示，null 表示未在导入） */
export const importProgressAtom = atom<string | null>(null);

function setImportProgress(text: string | null) {
    getDefaultStore().set(importProgressAtom, text);
}
const localSheetStateMapper = new StateMapper(() => localSheet);

/**
 * 启动装载本地库。
 *
 * **不再逐条 does-exist 摸底**：那段「整表遍历、逐条 exists()」在库上千首时要串行摸上千次盘，
 * 是冷启动最重的一笔 IO。文件在不在的真相已经由 core 扫描引擎维护（增量指纹结算），
 * 这里没必要重复确认一遍——只在「core 还没有任何库快照」（首次安装 / 从未扫描）时保留摸底，
 * 作为没有引擎兜底时的最后一道保险。
 */
export async function setup() {
    const sheet = await getStorage<IMusic.IMusicItem[]>(StorageKeys.LocalMusicSheet);
    if (!sheet) {
        await setStorage(StorageKeys.LocalMusicSheet, []);
        localSheetStateMapper.notify();
        return;
    }
    const hasCoreSnapshot = !!getDefaultStore().get(libraryAtom);
    if (hasCoreSnapshot) {
        // 引擎已托管：直接信任持久化快照，列表页也读 core，不存在「显示了不存在的歌」
        localSheet = sheet;
        localSheetStateMapper.notify();
        return;
    }
    let validSheet: IMusic.IMusicItem[] = [];
    for (const musicItem of sheet) {
        const localPath = getLocalPath(musicItem);
        if (localPath && (await exists(localPath))) {
            validSheet.push(musicItem);
        }
    }
    if (validSheet.length !== sheet.length) {
        await setStorage(StorageKeys.LocalMusicSheet, validSheet);
    }
    localSheet = validSheet;
    localSheetStateMapper.notify();
}

export async function addMusic(
    musicItem: IMusic.IMusicItem | IMusic.IMusicItem[],
) {
    if (!Array.isArray(musicItem)) {
        musicItem = [musicItem];
    }
    let newSheet = [...localSheet];
    musicItem.forEach(mi => {
        if (localSheet.findIndex(_ => isSameMediaItem(mi, _)) === -1) {
            newSheet.push(mi);
        }
    });
    await setStorage(StorageKeys.LocalMusicSheet, newSheet);
    localSheet = newSheet;
    localSheetStateMapper.notify();
}

function addMusicDraft(musicItem: IMusic.IMusicItem | IMusic.IMusicItem[]) {
    if (!Array.isArray(musicItem)) {
        musicItem = [musicItem];
    }
    let newSheet = [...localSheet];
    musicItem.forEach(mi => {
        if (localSheet.findIndex(_ => isSameMediaItem(mi, _)) === -1) {
            newSheet.push(mi);
        }
    });
    localSheet = newSheet;
    localSheetStateMapper.notify();
}

async function saveLocalSheet() {
    await setStorage(StorageKeys.LocalMusicSheet, localSheet);
}

/**
 * 从本地音乐移除一首歌。
 *
 * 删盘不在这里做：文件删除的唯一实现是 `core/localMusic.deleteFilesAt`
 * （unlink + 清播放锚点 + 从扫描库移除 + 广播「文件已删除」让下载记录同步收账）。
 * 本函数只负责 legacy 表的记账，避免两套库各删一次盘、各自留下悬空记录。
 *
 * 不删文件时同样通知 core 从扫描库移除——否则下次扫描会把这歌又扫回来，
 * 用户看到的「删掉了又出现」就是这个原因。
 */
export async function removeMusic(
    musicItem: IMusic.IMusicItem,
    deleteOriginalFile = false,
) {
    const idx = localSheet.findIndex(_ => isSameMediaItem(_, musicItem));
    let newSheet = [...localSheet];
    if (idx !== -1) {
        const localMusicItem = localSheet[idx];
        newSheet.splice(idx, 1);
        const localPath =
            getLocalPath(musicItem) ??
            (localMusicItem ? getLocalPath(localMusicItem) : undefined);
        if (localPath) {
            if (deleteOriginalFile) {
                const report = await localMusic.deleteFilesAt([localPath]);
                if (report.failed > 0) {
                    // 失败码翻成人话抛给调用方（面板里会拼进 Toast），不让失败静默
                    const code = report.failures[0]?.code ?? "unknown";
                    throw new Error(deleteFailMessage(code));
                }
            } else {
                localMusic.removeFromLibrary([
                    { platform: musicItem.platform, id: musicItem.id },
                ]);
            }
        }
    }
    localSheet = newSheet;
    localSheetStateMapper.notify();
    saveLocalSheet();
}

/** 删除失败码 → 用户可读原因 */
function deleteFailMessage(code: string): string {
    switch (code) {
        case "permission":
            return i18n.t("localMusic.deleteNoPermission");
        case "notFound":
            return i18n.t("localMusic.deleteNotFound");
        case "io":
            return i18n.t("localMusic.deleteIoFailed");
        default:
            return i18n.t("localMusic.deleteFailed");
    }
}

/** 当前导入动作的令牌：取消/重新发起时旧的一轮据此作废 */
let importToken: string | null = null;

function cancelImportLocal() {
    importToken = null;
    localMusic.cancelScan();
    setImportProgress(null);
}

/**
 * 导入本地音乐（选中若干目录）
 *
 * 扫盘只有引擎一处实现：这里把选中目录临时设成扫描根、起一轮 core 扫描，
 * 扫完再把用户原来的扫描范围恢复回去——不然「导入一次某目录」会悄悄改掉全局设置。
 * 完成后从 core 库镜像进 legacy 表，让编辑器/旧面板同源可见。
 */
async function importLocal(_folderPaths: string[]): Promise<boolean> {
    if (!_folderPaths.length) {
        return true;
    }
    const token = nanoid();
    importToken = token;
    const prevSettings = localMusic.getScanSettings();
    setImportProgress(i18n.t("localMusic.scanLocalMusic"));
    localMusic.setScanSettings({ mode: "custom", includedDirs: _folderPaths });
    localMusic.startScan();

    const store = getDefaultStore();
    return new Promise<boolean>((resolve, reject) => {
        let unsub: () => void = () => undefined;
        const finish = (ok: boolean) => {
            unsub();
            if (token === importToken) {
                importToken = null;
                setImportProgress(null);
                // 恢复用户原本的扫描范围；手动导入只是一次性动作
                localMusic.setScanSettings({
                    mode: prevSettings.mode,
                    includedDirs: prevSettings.includedDirs,
                });
            }
            if (!ok) {
                reject(new Error("Import Broken"));
                return;
            }
            addMusic(toLegacyItems(localMusic.getMusicList()));
            resolve(true);
        };
        unsub = store.sub(scanStatusAtom, () => {
            const status = store.get(scanStatusAtom);
            if (status === "completed") {
                finish(true);
            } else if (status === "cancelled" || status === "failed") {
                finish(false);
            }
        });
    });
}

/** 是否为本地音乐（返回条目本体，供调用方取 localPath） */
function isLocalMusic(
    musicItem: ICommon.IMediaBase | null,
): IMusic.IMusicItem | undefined {
    if (!musicItem) {
        return undefined;
    }
    // core 是唯一真源：先在它的列表里找（含扫描与下载成品），找不到才回落到 legacy 表
    const coreMatch = (localMusic.getMusicList() as unknown as IMusic.IMusicItem[]).find(_ =>
        isSameMediaItem(_, musicItem),
    );
    if (coreMatch) {
        return coreMatch;
    }
    return localSheet.find(_ => isSameMediaItem(_, musicItem));
}

/** 状态-是否为本地音乐 */
function useIsLocal(musicItem: IMusic.IMusicItem | null) {
    const localMusicState = localSheetStateMapper.useMappedState();
    const [isLocal, setIsLocal] = useState<boolean>(!!isLocalMusic(musicItem));
    useEffect(() => {
        if (!musicItem) {
            setIsLocal(false);
        } else {
            setIsLocal(!!isLocalMusic(musicItem));
        }
    }, [localMusicState, musicItem]);
    return isLocal;
}

function getMusicList() {
    return localSheet;
}

async function updateMusicList(newSheet: IMusic.IMusicItem[]) {
    const _localSheet = [...newSheet];
    try {
        await setStorage(StorageKeys.LocalMusicSheet, _localSheet);
        localSheet = _localSheet;
        localSheetStateMapper.notify();
    } catch {}
}

const LocalMusicSheet = {
    setup,
    addMusic,
    removeMusic,
    addMusicDraft,
    saveLocalSheet,
    importLocal,
    cancelImportLocal,
    isLocalMusic,
    useIsLocal,
    getMusicList,
    useMusicList: localSheetStateMapper.useMappedState,
    updateMusicList,
};

export default LocalMusicSheet;
