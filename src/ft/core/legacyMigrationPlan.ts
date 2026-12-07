/**
 * 旧版本地库并入 core 的「计划」部分（纯函数，无 IO / 无 RN 依赖）
 *
 * 背景：1.0.3.x 的本地曲目存在 legacy `LocalMusicSheet` 里，1.0.4.0 起 core 是唯一真源。
 * 存量用户机器上必然存在「legacy 有、core 没有」的曲目——它们不会自动出现在 core 里，
 * 因为 core 只认自己扫过/下载过的文件。这里负责算出该补哪些目录。
 *
 * 原则：**只做加法**。不删 legacy、不改 legacy 字段，扫描成功后由上层镜像回 legacy；
 * 中途失败（权限拒绝、扫描取消、目录不存在）时 legacy 原样可用，回滚成本为零。
 */
const isFiniteText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

/** legacy 条目 → 绝对路径（兼容 url=file://、内部 localPath、裸绝对路径三种历史写法） */
export function legacyItemPath(item: IMusic.IMusicItem | null | undefined): string | null {
    if (!item) {
        return null;
    }
    const internal = (item as any)?.$?.localPath;
    const url = isFiniteText((item as any)?.url) ? ((item as any).url as string) : "";
    let raw: string | null = null;
    if (isFiniteText(url) && url.startsWith("file://")) {
        raw = url.slice("file://".length);
    } else if (isFiniteText(internal)) {
        raw = internal;
    } else if (isFiniteText(url) && url.startsWith("/")) {
        raw = url;
    }
    if (!raw) {
        return null;
    }
    try {
        // 目录名里的空格/中文常被编码成 %20/%E6%AD%8C，不解码会扫不到
        raw = raw.split("/").map(decodeURIComponent).join("/");
    } catch {
        // decodeURIComponent 遇到孤立 '%' 会抛：保留原串，别让一条坏数据中断整次迁移
    }
    return raw.startsWith("/") ? raw : null;
}

/** 由文件路径取所在目录（不做磁盘校验，只做字符串裁剪） */
export function dirOfPath(path: string): string {
    const trimmed = path.replace(/\/+$/, "");
    const idx = trimmed.lastIndexOf("/");
    return idx > 0 ? trimmed.slice(0, idx) : "/";
}

export interface IMigrationPlan {
    /** legacy 有、core 没有的条目数 */
    legacyOnlyCount: number;
    /** 这些条目对应的绝对路径（去重） */
    paths: string[];
    /** 本批需要临时纳入扫描的目录（去重、曲目多的目录优先） */
    dirs: string[];
    /** 本批之后还剩几个目录没扫（>0 表示要分批继续，不能收口） */
    remainingDirs: number;
    /** legacy 里无法解析出绝对路径的条数（这类只能在列表里看，播放不了，也不迁移） */
    unresolvable: number;
}

const identityKey = (item: { platform?: string; id?: string | number } | null | undefined) =>
    `${item?.platform ?? ""}@${item?.id ?? ""}`;

/**
 * 算出迁移计划。
 * @param legacy legacy 表当前内容
 * @param core core 库当前内容（只需要 platform + id）
 * @param maxDirs 单批最多纳入几个目录（每多一个目录，扫描多一棵树；分批可以避免一次扫太久）
 * @param doneDirs 已经扫完的目录（落盘记录）：从候选里剔除，保证多批不会重复扫描、也不会永远只扫前几个
 */
export function planLegacyMigration(
    legacy: readonly IMusic.IMusicItem[] | null | undefined,
    core: readonly { platform?: string; id?: string | number }[] | null | undefined,
    maxDirs = 24,
    doneDirs: readonly string[] = [],
): IMigrationPlan {
    const coreKeys = new Set((core ?? []).map(identityKey));
    const paths: string[] = [];
    const pathSet = new Set<string>();
    let unresolvable = 0;

    for (const item of legacy ?? []) {
        if (!item) {
            continue;
        }
        if (coreKeys.has(identityKey(item))) {
            continue;
        }
        const path = legacyItemPath(item);
        if (!path) {
            unresolvable += 1;
            continue;
        }
        if (!pathSet.has(path)) {
            pathSet.add(path);
            paths.push(path);
        }
    }

    // 按「该目录下有多少首歌」排序，少量目录尽量覆盖多数曲目
    const countByDir = new Map<string, number>();
    for (const path of paths) {
        const dir = dirOfPath(path);
        countByDir.set(dir, (countByDir.get(dir) ?? 0) + 1);
    }
    const done = new Set(doneDirs);
    const allDirs = [...countByDir.entries()]
        .filter(([dir]) => !done.has(dir))
        .sort((a, b) => b[1] - a[1])
        .map(([dir]) => dir);
    const limit = Math.max(1, maxDirs);
    const dirs = allDirs.slice(0, limit);

    return {
        legacyOnlyCount: paths.length + unresolvable,
        paths,
        dirs,
        remainingDirs: Math.max(0, allDirs.length - dirs.length),
        unresolvable,
    };
}
