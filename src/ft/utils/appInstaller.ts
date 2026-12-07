import {
    mkdir,
    exists,
    unlink,
    stat,
    moveFile,
    writeFile,
    readFile,
    read,
    downloadFile,
    stopDownload,
} from "@dr.pogodin/react-native-fs";
import i18n from "@ft/i18n";
import {
    isApkInstallAvailable,
    canInstallUnknownApps,
    installApk,
    openInstallSettings,
} from "@ft/native/apkInstaller";
import pathConst from "@ft/tokens/pathConst";
import { getFileName } from "@ft/utils/fileUtils";
import { errorLog } from "@ft/utils/log";
import { Platform } from "react-native";

export interface DownloadProgress {
    /** 0-100 */
    percent: number;
    /** 已下载字节 */
    received: number;
    /** 总字节（若服务端未返回则为 0） */
    total: number;
}

export interface DownloadApkOptions {
    /** APK 直链（单个，兼容旧调用；同时作为多源回退列表的第一个） */
    url: string;
    /**
     * APK 候选下载源（按优先级排列）。
     * 国内直连 github.com 常超时，这里内置「官方直链 + 多个加速镜像」，
     * 逐个尝试，任一源下载并校验通过即采用；全部失败才抛错。
     * 不传时退化为只用 url 单源下载。
     */
    apkUrls?: string[];
    /** 保存文件名 */
    fileName?: string;
    /** 下载进度回调 */
    onProgress?: (p: DownloadProgress) => void;
}

export interface DownloadApkResult {
    /** 下载成功后 APK 的绝对路径 */
    filePath: string;
    /** 是否已调起系统安装界面 */
    installLaunched: boolean;
    /** 是否需要用户先去开启「安装未知应用」权限 */
    needInstallPermission: boolean;
    /** 本次是否复用了已下载的安装包（未重新下载） */
    reused: boolean;
}

const APK_DIR = `${pathConst.basePath}/update`;
/** APK 体积下限：小于此值视为残缺/损坏文件（正常 APK 至少数 MB） */
const MIN_VALID_APK_SIZE = 1024 * 1024;
/** 下载临时文件后缀：正式文件永远由临时文件校验通过后原子改名而来 */
const PART_SUFFIX = ".part";
/** 校验元数据后缀：记录下载来源与期望大小，只有校验通过才写 */
const META_SUFFIX = ".meta.json";

interface ApkMeta {
    url: string;
    size: number;
    completedAt: number;
}

/** 确保 APK 下载目录存在 */
async function ensureDir() {
    if (!(await exists(APK_DIR))) {
        await mkdir(APK_DIR);
    }
}

/** 从直链推断 APK 文件名，兜底固定名（复用通用 getFileName，避免重复实现） */
function fileNameFromUrl(url: string): string {
    try {
        const name = decodeURIComponent(getFileName(url.split("?")[0] ?? ""));
        if (name && name.toLowerCase().endsWith(".apk")) return name;
    } catch {
        // ignore
    }
    return "freetune-update.apk";
}

/** 由 url 得到本机保存路径（供下载前复用判断与安装共用） */
export function getApkPath(url: string, fileName?: string): string {
    return `${APK_DIR}/${fileName ?? fileNameFromUrl(url)}`;
}

/**
 * APK 完整性校验（三重）：
 * 1. 文件存在且体积 > 下限；
 * 2. 有校验元数据，且来源 url 与期望大小吻合（证明是本次校验通过的完整包）；
 * 3. 文件尾部含 ZIP EOCD 签名「PK\x05\x06」——截断包/半截包一律没有。
 *
 * 三者缺一不可，杜绝「下载一半的残缺包被当成完整包直接安装」。
 */
export async function isCompleteApk(
    filePath: string,
    url: string,
): Promise<boolean> {
    try {
        if (!(await exists(filePath))) return false;
        const info = await stat(filePath);
        if (!info.isFile() || info.size <= MIN_VALID_APK_SIZE) return false;

        const metaPath = filePath + META_SUFFIX;
        if (!(await exists(metaPath))) return false;
        let meta: ApkMeta;
        try {
            meta = JSON.parse(await readFile(metaPath, "utf8"));
        } catch {
            return false;
        }
        if (
            !meta ||
            meta.url !== url ||
            typeof meta.size !== "number" ||
            meta.size !== info.size
        ) {
            return false;
        }

        // 读取文件尾部 64KB，从后向前找 ZIP EOCD 签名
        const tailLen = Math.min(65557, info.size);
        const tailBytes = decodeBase64(
            await read(
                filePath,
                tailLen,
                Math.max(0, info.size - tailLen),
                "base64",
            ),
        );
        if (!hasZipEocd(tailBytes)) return false;

        return true;
    } catch (e) {
        errorLog("APK 完整性校验失败", e);
        return false;
    }
}

/** base64 → Uint8Array（Hermes 无 Buffer，用 atob） */
function decodeBase64(b64: string): Uint8Array {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
}

/** 在尾部字节中查找 ZIP End-Of-Central-Directory 签名 0x50 0x4B 0x05 0x06 */
function hasZipEocd(bytes: Uint8Array): boolean {
    for (let i = bytes.length - 4; i >= 0; i--) {
        if (
            bytes[i] === 0x50 &&
            bytes[i + 1] === 0x4b &&
            bytes[i + 2] === 0x05 &&
            bytes[i + 3] === 0x06
        ) {
            return true;
        }
    }
    return false;
}

/** 清理某个 APK 的所有残留（正式文件、元数据、临时文件） */
async function cleanupApk(filePath: string) {
    for (const p of [filePath, filePath + META_SUFFIX, filePath + PART_SUFFIX]) {
        try {
            if (await exists(p)) await unlink(p);
        } catch {
            // ignore
        }
    }
}

/**
 * 判断本地是否已有可复用的完整 APK。
 * 保留此导出以兼容既有调用；必须使用严格校验，不再只看文件大小。
 */
export async function hasUsableApk(filePath: string, url?: string): Promise<boolean> {
    if (!url) return false;
    return isCompleteApk(filePath, url);
}

/** 单个下载源的连接超时（毫秒）：这段时间内没有任何响应头/进度就换下一个源 */
const CONNECT_TIMEOUT_MS = 12000;
/**
 * 整体超时：慢网下 3 分钟可能连一个 50MB 的包都下不完，
 * 因此按 contentLength 动态放宽（按最低 40KB/s 估算），
 * 下限 3 分钟、上限 10 分钟，既不让坏源挂死，也不误杀正常慢速下载。
 */
const MIN_DOWNLOAD_TIMEOUT_MS = 3 * 60 * 1000;
const MAX_DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;
const ASSUMED_MIN_SPEED_BPS = 40 * 1024;

/** 数组去重且保序 */
function uniqueUrls(urls: (string | undefined)[]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const u of urls) {
        if (u && !seen.has(u)) {
            seen.add(u);
            result.push(u);
        }
    }
    return result;
}

/**
 * 用单个 url 尝试下载到临时文件并严格校验，成功返回文件大小。
 * 失败/超时会清理临时文件并抛错，由上层决定是否换下一个源。
 * activeUrl：本次实际写入元数据的 url（可能与 options.url 不同）。
 */
async function tryDownloadFromUrl(
    url: string,
    partPath: string,
    options: DownloadApkOptions,
): Promise<number> {
    let expectedSize = 0;
    let jobId: number | undefined;
    let connectTimer: ReturnType<typeof setTimeout> | undefined;
    let totalTimer: ReturnType<typeof setTimeout> | undefined;
    let rejectTotal: ((reason?: any) => void) | undefined;
    let settled = false;

    const clearTimers = () => {
        if (connectTimer) clearTimeout(connectTimer);
        if (totalTimer) clearTimeout(totalTimer);
        connectTimer = undefined;
        totalTimer = undefined;
    };

    const abort = () => {
        if (jobId !== undefined) {
            try {
                stopDownload(jobId);
            } catch {
                // ignore
            }
        }
    };

    /** 按已知的包体大小重新安排整体超时（contentLength 未知时按最小值兜底） */
    const scheduleTotalTimeout = (size: number) => {
        if (totalTimer) clearTimeout(totalTimer);
        const estimated =
            size > 0 ? (size / ASSUMED_MIN_SPEED_BPS) * 1000 : MIN_DOWNLOAD_TIMEOUT_MS;
        const timeoutMs = Math.min(
            MAX_DOWNLOAD_TIMEOUT_MS,
            Math.max(MIN_DOWNLOAD_TIMEOUT_MS, estimated),
        );
        totalTimer = setTimeout(() => {
            if (!settled) {
                abort();
                rejectTotal?.(new Error(i18n.t("install.downloadTimeout")));
            }
        }, timeoutMs);
    };

    try {
        const { promise, jobId: id } = downloadFile({
            fromUrl: url,
            toFile: partPath,
            background: true,
            begin: res => {
                // 收到响应头即视为连上了，取消连接超时计时
                if (connectTimer) {
                    clearTimeout(connectTimer);
                    connectTimer = undefined;
                }
                expectedSize = res.contentLength ?? 0;
                // 拿到包体大小后按最低速度估算整体超时，避免慢网被 3 分钟误杀
                scheduleTotalTimeout(expectedSize);
                options.onProgress?.({
                    percent: 0,
                    received: 0,
                    total: expectedSize,
                });
            },
            progress: res => {
                // 有进度也刷新连接计时（防止 begin 后长时间无数据）
                if (connectTimer) {
                    clearTimeout(connectTimer);
                    connectTimer = undefined;
                }
                const total = res.contentLength ?? expectedSize ?? 0;
                const percent =
                    total > 0
                        ? Math.min(100, Math.round((res.bytesWritten / total) * 100))
                        : 0;
                options.onProgress?.({
                    percent,
                    received: res.bytesWritten,
                    total,
                });
            },
        });
        jobId = id;

        // 连接超时：一直没有任何响应就取消，换源
        const connectPromise = new Promise<never>((_, reject) => {
            connectTimer = setTimeout(() => {
                if (!settled) {
                    abort();
                    reject(new Error(i18n.t("install.connectTimeout")));
                }
            }, CONNECT_TIMEOUT_MS);
        });
        // 整体超时：先按最小值兜底，begin 拿到 contentLength 后再动态放宽
        const totalPromise = new Promise<never>((_, reject) => {
            rejectTotal = reject;
        });
        scheduleTotalTimeout(0);

        const result = await Promise.race([promise, connectPromise, totalPromise]);
        settled = true;
        clearTimers();

        if (result.statusCode < 200 || result.statusCode >= 300) {
            throw new Error(i18n.t("install.httpFail", { status: result.statusCode }));
        }

        // 临时文件落盘后做严格校验：体积 + 服务端期望大小 + ZIP 结构
        const partInfo = await stat(partPath);
        if (
            partInfo.size <= MIN_VALID_APK_SIZE ||
            (expectedSize > 0 && Math.abs(partInfo.size - expectedSize) > 1)
        ) {
            throw new Error(i18n.t("install.incomplete"));
        }
        const partBytes = decodeBase64(
            await read(
                partPath,
                Math.min(65557, partInfo.size),
                Math.max(0, partInfo.size - Math.min(65557, partInfo.size)),
                "base64",
            ),
        );
        if (!hasZipEocd(partBytes)) {
            throw new Error(i18n.t("install.verifyFail"));
        }

        return partInfo.size;
    } catch (e) {
        settled = true;
        clearTimers();
        abort();
        // 清理本次残缺临时文件，保证换源时从一个干净文件开始
        try {
            if (await exists(partPath)) await unlink(partPath);
        } catch {
            // ignore
        }
        throw e;
    }
}

/**
 * 确保本地存在可安装的 APK：完整包则复用，否则清理所有残留后重新下载。
 * 下载先写临时文件，校验通过后原子改名为正式文件并写元数据；
 * 多个候选源按顺序自动回退，任一成功即用，全部失败才抛错。
 */
async function prepareApk(
    options: DownloadApkOptions,
): Promise<{ filePath: string; reused: boolean }> {
    await ensureDir();
    const filePath = getApkPath(options.url, options.fileName);
    const partPath = filePath + PART_SUFFIX;

    // 已有完整包 → 直接复用（用任一候选 url 匹配元数据都算同一个包）
    const candidateUrls = uniqueUrls([...(options.apkUrls ?? []), options.url]);
    for (const u of candidateUrls) {
        if (await isCompleteApk(filePath, u)) {
            options.onProgress?.({ percent: 100, received: 1, total: 1 });
            return { filePath, reused: true };
        }
    }

    // 无论残缺还是旧版本，全部清干净再下（含临时文件和元数据）
    await cleanupApk(filePath);

    let lastError: unknown = new Error(i18n.t("install.noSource"));
    for (const url of candidateUrls) {
        try {
            const size = await tryDownloadFromUrl(url, partPath, options);
            // 校验通过：原子改名为正式文件，并写元数据（记录实际成功的源）
            await moveFile(partPath, filePath);
            await writeFile(
                filePath + META_SUFFIX,
                JSON.stringify({
                    url,
                    size,
                    completedAt: Date.now(),
                } as ApkMeta),
                "utf8",
            );
            options.onProgress?.({ percent: 100, received: 1, total: 1 });
            return { filePath, reused: false };
        } catch (e) {
            lastError = e;
            errorLog("APK 下载源失败，尝试下一个", `${url} | ${String(e)}`);
            // 该源残留清理（tryDownloadFromUrl 内已清，这里兜底）
            try {
                if (await exists(partPath)) await unlink(partPath);
            } catch {
                // ignore
            }
        }
    }
    throw lastError;
}

/** 检查安装权限并调起系统安装界面；安装前再校验一次，防止残缺包被安装 */
export async function installPreparedApk(
    filePath: string,
    url?: string | string[],
): Promise<{ installLaunched: boolean; needInstallPermission: boolean }> {
    // 双保险：调起安装前再校验一次完整性，残缺包直接拒绝安装。
    // 传入候选 url 列表时，元数据 url 命中任一即可（下载可能来自某个镜像源）。
    const urls = url ? (Array.isArray(url) ? url : [url]) : [];
    if (urls.length > 0) {
        let complete = false;
        for (const u of urls) {
            if (await isCompleteApk(filePath, u)) {
                complete = true;
                break;
            }
        }
        if (!complete) {
            await cleanupApk(filePath);
            throw new Error(i18n.t("install.corrupt"));
        }
    }
    const allowed = await canInstallUnknownApps();
    if (!allowed) {
        await openInstallSettings();
        return { installLaunched: false, needInstallPermission: true };
    }
    try {
        await installApk(filePath);
        return { installLaunched: true, needInstallPermission: false };
    } catch (e) {
        errorLog("调起安装失败", e);
        throw e;
    }
}

/**
 * 一步到位：确保本地有包（优先复用）→ 检查权限 → 调起安装。
 * iOS 不支持侧载，调用方应改用浏览器入口。
 */
export async function downloadAndInstallApk(
    options: DownloadApkOptions,
): Promise<DownloadApkResult> {
    if (Platform.OS !== "android" || !isApkInstallAvailable) {
        throw new Error(i18n.t("install.unsupported"));
    }
    const { filePath, reused } = await prepareApk(options);
    const verifyUrls = uniqueUrls([...(options.apkUrls ?? []), options.url]);
    const { installLaunched, needInstallPermission } = await installPreparedApk(
        filePath,
        verifyUrls,
    );
    return { filePath, installLaunched, needInstallPermission, reused };
}

export { isApkInstallAvailable };
