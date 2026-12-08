/**
 * 推荐歌单标签归一化的回归测试
 *
 * 音源两种真实形态（扁平 / 分组）都必须能解析成同一结构，
 * 否则首页「宝藏歌单」会再次整块空白（历史 bug）。
 */
import { normalizeSheetTags } from "./sheetTags";

const tagA = { id: "qq:10000000", source: "qq", name: "10000000", title: "QQ音乐" };
const tagB = { id: "netease:华语", source: "netease", name: "华语", title: "华语" };

describe("normalizeSheetTags", () => {
    it("扁平形态：data 是标签数组", () => {
        const result = normalizeSheetTags({ data: [tagA, tagB] });
        expect(result.flat).toEqual([tagA, tagB]);
        // 扁平形态合成一个匿名分组，方便标签面板统一渲染
        expect(result.groups).toEqual([{ title: "", data: [tagA, tagB] }]);
        expect(result.pinned).toEqual([]);
    });

    it("分组形态：data 是 {title,data} 分组", () => {
        const result = normalizeSheetTags({
            data: [{ title: "QQ音乐", data: [tagA] }],
        });
        expect(result.flat).toEqual([tagA]);
        expect(result.groups).toHaveLength(1);
        expect(result.groups[0]?.title).toBe("QQ音乐");
    });

    it("分组里带空/异常项时跳过，不污染扁平视图", () => {
        const result = normalizeSheetTags({
            data: [{ title: "坏分组", data: [null, {}, { id: "" }, tagB] }],
        });
        expect(result.flat).toEqual([tagB]);
        expect(result.groups).toEqual([{ title: "坏分组", data: [tagB] }]);
    });

    it("pinned 单独归一，且不重复进扁平视图以外的分组", () => {
        const result = normalizeSheetTags({ pinned: [tagA], data: [tagB] });
        expect(result.pinned).toEqual([tagA]);
        expect(result.flat).toEqual([tagB]);
    });

    it("脏数据（null / 字符串 / 空对象）一律返回空结构，不抛错", () => {
        for (const input of [null, undefined, "", 0, {}, { data: "x" }]) {
            const result = normalizeSheetTags(input as never);
            expect(result.flat).toEqual([]);
            expect(result.groups).toEqual([]);
            expect(result.pinned).toEqual([]);
        }
    });
});
