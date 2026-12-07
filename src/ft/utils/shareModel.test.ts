import {
    POSTER_LYRIC_MAX_CHARS,
    POSTER_LYRIC_MAX_LINES,
    POSTER_TITLE_MAX,
    buildPlaylistSnapshot,
    clampPosterLyric,
    clampPosterTitle,
    serializePlaylistSnapshot,
    sheetSelectionKey,
} from "./shareModel";

/**
 * 分享产物契约
 *
 * 这些逻辑以前嵌在面板组件里，只有上机点一次才知道对不对：
 * 标题溢出画布、歌词只出三行、快照把几千首曲子塞进 JSON——都是用户一眼可见的事故。
 */
describe("海报标题裁切", () => {
    it("不超长原样返回", () => {
        expect(clampPosterTitle("晴天")).toBe("晴天");
    });

    it("刚好等于上限不截断", () => {
        const exact = "a".repeat(POSTER_TITLE_MAX);
        expect(clampPosterTitle(exact)).toBe(exact);
    });

    it("超出上限按字数截断并补省略号", () => {
        const long = "a".repeat(POSTER_TITLE_MAX + 1);
        const out = clampPosterTitle(long);
        expect(out).toBe(`${"a".repeat(POSTER_TITLE_MAX)}…`);
        expect(out.length).toBe(POSTER_TITLE_MAX + 1);
    });

    it("空标题不崩", () => {
        expect(clampPosterTitle("")).toBe("");
    });
});

describe("歌词裁切", () => {
    it("没有歌词时返回空数组（海报退回单曲版式）", () => {
        expect(clampPosterLyric(undefined)).toEqual([]);
        expect(clampPosterLyric([])).toEqual([]);
        expect(clampPosterLyric([""])).toEqual([]);
    });

    it("先滤空行再限量，空行不占 6 行名额", () => {
        const lines = ["", "  ", "第一句", "", "第二句", "", "第三句", "第四句", "第五句", "第六句", "第七句"];
        const out = clampPosterLyric(lines);
        expect(out).toHaveLength(POSTER_LYRIC_MAX_LINES);
        expect(out[0]).toBe("第一句");
        // 取到第 6 个真实行「第六句」；若先 slice 再滤空，这里只会剩 3 句
        expect(out[POSTER_LYRIC_MAX_LINES - 1]).toBe("第六句");
    });

    it("每行超字数截断，行首尾空白被 trim", () => {
        const long = "b".repeat(POSTER_LYRIC_MAX_CHARS + 5);
        const out = clampPosterLyric([`   ${long}   `]);
        expect(out[0]).toBe(`${"b".repeat(POSTER_LYRIC_MAX_CHARS)}…`);
    });

    it("中文按字符计，不受字节长度影响", () => {
        const line = "写下这一句比较长的中文歌词来测试截断";
        expect(clampPosterLyric([line])[0]?.length).toBe(POSTER_LYRIC_MAX_CHARS + 1);
    });
});

describe("歌单选择键", () => {
    it("同 id 不同平台不会串选", () => {
        expect(sheetSelectionKey({ platform: "a", id: "1" })).not.toBe(
            sheetSelectionKey({ platform: "b", id: "1" }),
        );
    });

    it("数字 id 与字符串 id 归一", () => {
        expect(sheetSelectionKey({ platform: "a", id: 1 })).toBe(
            sheetSelectionKey({ platform: "a", id: "1" }),
        );
    });
});

describe("歌单快照", () => {
    const items = [
        { platform: "a", id: "1", title: "通勤", worksNum: 12, artwork: "art1" },
        { platform: "a", id: "2", title: "深夜" },
        { platform: "b", id: "3", coverImg: "cover3", worksNum: 0 },
    ];

    it("只导出选中的歌单", () => {
        const snap = buildPlaylistSnapshot(items, it => it.id === "2", "2026-12-07T00:00:00.000Z");
        expect(snap.playlists.map(it => it.id)).toEqual(["2"]);
    });

    it("缺字段有确定默认值（title 空串、artwork 回落封面、数量 0）", () => {
        const snap = buildPlaylistSnapshot(items, () => true, "2026-12-07T00:00:00.000Z");
        const second = snap.playlists[1];
        expect(second?.title).toBe("深夜");
        expect(second?.artwork).toBe("");
        expect(second?.musicCount).toBe(0);
        expect(snap.playlists[2]?.artwork).toBe("cover3");
    });

    it("头信息带 app/version/时间，供以后做导入校验", () => {
        const snap = buildPlaylistSnapshot(items, () => true, "2026-12-07T00:00:00.000Z");
        expect(snap.app).toBe("FreeTune");
        expect(snap.version).toBe(1);
        expect(snap.exportedAt).toBe("2026-12-07T00:00:00.000Z");
    });

    it("快照里不含曲目内容（否则上千首会把文件撑到十几 MB）", () => {
        const snap = buildPlaylistSnapshot(
            [{ ...items[0], musicList: [{ id: "x" }, { id: "y" }] } as any],
            () => true,
            "2026-12-07T00:00:00.000Z",
        );
        expect(Object.keys(snap.playlists[0] ?? {})).toEqual([
            "platform",
            "id",
            "title",
            "artwork",
            "musicCount",
        ]);
    });

    it("序列化成 2 空格缩进 JSON 且可往返", () => {
        const snap = buildPlaylistSnapshot(items, () => true, "2026-12-07T00:00:00.000Z");
        const text = serializePlaylistSnapshot(snap);
        expect(text).toContain('\n  "app"');
        expect(JSON.parse(text)).toEqual(snap);
    });

    it("空选择产出空数组，不是崩或 undefined", () => {
        const snap = buildPlaylistSnapshot(items, () => false, "2026-12-07T00:00:00.000Z");
        expect(snap.playlists).toEqual([]);
    });
});
