import { dirOfPath, legacyItemPath, planLegacyMigration } from "./legacyMigrationPlan";

/**
 * 旧库并入计划
 *
 * 这份计划决定「启动时去扫哪些目录」。算错的方向只有两种：
 * 少算 → 存量用户的歌永远进不了新库；多算 → 每次启动都去扫别人的整个相册/下载盘。
 * 两者都不可接受，所以把边界逐条钉死。
 */
const legacyItem = (id: string, extra: Record<string, any> = {}) =>
    ({ platform: "本地", id, ...extra }) as any;

describe("legacyItemPath", () => {
    it("url=file:// 解开并对 %20 解码", () => {
        expect(legacyItemPath(legacyItem("1", { url: "file:///storage/my%20music/a.mp3" }))).toBe(
            "/storage/my music/a.mp3",
        );
    });

    it("内部 localPath 优先于裸 url（历史数据两种写法都可能有）", () => {
        expect(
            legacyItemPath(legacyItem("1", { url: "http://x/a.mp3", $: { localPath: "/sd/a.mp3" } })),
        ).toBe("/sd/a.mp3");
    });

    it("裸绝对路径直接用", () => {
        expect(legacyItemPath(legacyItem("1", { url: "/sd/a.mp3" }))).toBe("/sd/a.mp3");
    });

    it("远程 url、纯 id 条目返回 null（迁移不认非本地文件）", () => {
        expect(legacyItemPath(legacyItem("1", { url: "https://x/a.mp3" }))).toBeNull();
        expect(legacyItemPath(legacyItem("1"))).toBeNull();
        expect(legacyItemPath(null)).toBeNull();
    });

    it("孤立 % 号不抛异常，退化成原串", () => {
        expect(legacyItemPath(legacyItem("1", { url: "file:///sd/100%/a.mp3" }))).toBe("/sd/100%/a.mp3");
    });
});

describe("dirOfPath", () => {
    it("取最后一段父目录", () => {
        expect(dirOfPath("/sd/Music/a.mp3")).toBe("/sd/Music");
    });

    it("多层目录只取直接父目录", () => {
        expect(dirOfPath("/sd/Music/rock/live/a.mp3")).toBe("/sd/Music/rock/live");
    });

    it("末尾斜杠不影响", () => {
        expect(dirOfPath("/sd/Music/")).toBe("/sd");
    });
});

describe("planLegacyMigration", () => {
    const core = (id: string) => ({ platform: "本地", id });

    it("core 已有的不重复迁移", () => {
        const plan = planLegacyMigration(
            [legacyItem("a", { url: "file:///sd/a.mp3" }), legacyItem("b", { url: "file:///sd/b.mp3" })],
            [core("a")],
        );
        expect(plan.paths).toEqual(["/sd/b.mp3"]);
        expect(plan.legacyOnlyCount).toBe(1);
    });

    it("两库完全一致时计划为空（不会触发扫描）", () => {
        const plan = planLegacyMigration([legacyItem("a", { url: "file:///sd/a.mp3" })], [core("a")]);
        expect(plan.dirs).toEqual([]);
        expect(plan.paths).toEqual([]);
        expect(plan.remainingDirs).toBe(0);
    });

    it("同目录合并成一个扫描目录，而不是每首歌一个", () => {
        const plan = planLegacyMigration(
            [
                legacyItem("a", { url: "file:///sd/Music/a.mp3" }),
                legacyItem("b", { url: "file:///sd/Music/b.mp3" }),
                legacyItem("c", { url: "file:///sd/Music/c.mp3" }),
            ],
            [],
        );
        expect(plan.dirs).toEqual(["/sd/Music"]);
        expect(plan.paths).toHaveLength(3);
    });

    it("目录多时按曲目数排序并截断，曲目多的目录优先保留", () => {
        const items = [
            ...["a", "b", "c"].map(id => legacyItem(id, { url: `file:///sd/Big/${id}.mp3` })),
            legacyItem("d", { url: "file:///sd/Small/d.mp3" }),
        ];
        const plan = planLegacyMigration(items, [], 1);
        expect(plan.dirs).toEqual(["/sd/Big"]);
        // 还剩 /sd/Small 没扫：分批要继续，不能收口
        expect(plan.remainingDirs).toBe(1);
    });

    it("解析不出路径的条目单独计数，不打断整次迁移", () => {
        const plan = planLegacyMigration(
            [legacyItem("a", { url: "https://x/a.mp3" }), legacyItem("b", { url: "file:///sd/b.mp3" })],
            [],
        );
        expect(plan.unresolvable).toBe(1);
        expect(plan.paths).toEqual(["/sd/b.mp3"]);
        expect(plan.dirs).toEqual(["/sd"]);
    });

    it("同一路径重复出现只扫一次", () => {
        const plan = planLegacyMigration(
            [legacyItem("a", { url: "file:///sd/a.mp3" }), legacyItem("b", { url: "file:///sd/a.mp3" })],
            [],
        );
        expect(plan.paths).toEqual(["/sd/a.mp3"]);
    });

    it("已扫过的目录被剔除，下一批换后面的目录（否则永远只扫前几个）", () => {
        const items = [
            ...["a", "b"].map(id => legacyItem(id, { url: `file:///sd/Big/${id}.mp3` })),
            legacyItem("c", { url: "file:///sd/Small/c.mp3" }),
            legacyItem("d", { url: "file:///sd/Other/d.mp3" }),
        ];
        const first = planLegacyMigration(items, [], 1);
        expect(first.dirs).toEqual(["/sd/Big"]);
        expect(first.remainingDirs).toBe(2);

        const second = planLegacyMigration(items, [], 1, first.dirs);
        expect(second.dirs).toEqual(["/sd/Small"]);
        expect(second.remainingDirs).toBe(1);

        const third = planLegacyMigration(items, [], 1, [...first.dirs, ...second.dirs]);
        expect(third.dirs).toEqual(["/sd/Other"]);
        expect(third.remainingDirs).toBe(0);
    });

    it("目录都已扫完时计划为空", () => {
        const plan = planLegacyMigration(
            [legacyItem("a", { url: "file:///sd/a.mp3" })],
            [],
            24,
            ["/sd"],
        );
        expect(plan.dirs).toEqual([]);
        expect(plan.remainingDirs).toBe(0);
    });

    it("空表/undefined 入参不崩", () => {
        expect(planLegacyMigration(undefined, undefined).legacyOnlyCount).toBe(0);
        expect(planLegacyMigration([], []).dirs).toEqual([]);
    });
});
