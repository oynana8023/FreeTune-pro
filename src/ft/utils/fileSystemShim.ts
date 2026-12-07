/**
 * expo-file-system 的最小替代：把 FreeTune 用到的 4 个 API 落到 @dr.pogodin/react-native-fs。
 * 这样不必引入 expo-file-system（上游未装），语义等价、少一个原生依赖。
 */
import * as RNFS from '@dr.pogodin/react-native-fs';

export interface FileInfo {
    exists: boolean;
    isDirectory?: boolean;
    size?: number;
    uri: string;
}

function stripScheme(uri: string): string {
    return uri.startsWith('file://') ? decodeURI(uri.slice(7)) : uri;
}

export async function getInfoAsync(uri: string): Promise<FileInfo> {
    const path = stripScheme(uri);
    const exists = await RNFS.exists(path);
    if (!exists) return { exists: false, uri };
    const stat = await RNFS.stat(path);
    return {
        exists: true,
        isDirectory: stat.isDirectory(),
        size: Number(stat.size),
        uri,
    };
}

export async function copyAsync(opts: { from: string; to: string }): Promise<void> {
    const from = stripScheme(opts.from);
    const to = stripScheme(opts.to);
    const toDir = to.slice(0, to.lastIndexOf('/'));
    if (toDir && !(await RNFS.exists(toDir))) {
        await RNFS.mkdir(toDir);
    }
    await RNFS.copyFile(from, to);
}

export async function deleteAsync(uri: string, opts?: { idempotent?: boolean }): Promise<void> {
    const path = stripScheme(uri);
    const exists = await RNFS.exists(path);
    if (!exists) {
        if (opts?.idempotent) return;
        throw new Error(`file not found: ${path}`);
    }
    await RNFS.unlink(path);
}

/** 旧 expo-file-system 的 encoding 选项：默认 utf8；读二进制图片时传 base64 */
export async function readAsStringAsync(
    uri: string,
    options?: { encoding?: 'utf8' | 'base64' },
): Promise<string> {
    return RNFS.readFile(stripScheme(uri), options?.encoding ?? 'utf8');
}

export async function writeAsStringAsync(uri: string, content: string): Promise<void> {
    await RNFS.writeFile(stripScheme(uri), content, 'utf8');
}
