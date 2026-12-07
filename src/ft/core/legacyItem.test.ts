// commonConst 会顺带引 reanimated（ESM 源码），单测里只取常量，直接给真值避免拉起整条动画链
jest.mock("@ft/tokens/commonConst", () => ({ internalSerializeKey: "$" }));

const internalSerializeKey = "$";

import { toLegacyItem, toLegacyItems } from "./legacyItem";

/**
 * core → legacy 的唯一转换处
 *
 * 两套库并存的过渡期，所有镜像写入都要经过这里。它一旦写错字段，
 * 症状是「本地音乐页同一首歌出现两条」或「点开提示文件不存在」，
 * 且只在有存量用户的机器上复现——所以用单测把字段契约钉住。
 */
describe("toLegacyItem", () => {
    const base = {
        platform: "本地",
        id: "abc123",
        title: "晴天",
        artist: "周杰伦",
        album: "叶惠美",
        artwork: "file:///cover.jpg",
        duration: 269000,
        url: "file:///storage/music/%E6%99%B4%E5%A4%A9.mp3",
    };

    it("身份沿用 core 的 platform + id，不重新计算（否则会与 legacy 里同曲不同 id）", () => {
        const item = toLegacyItem(base);
        expect(item?.platform).toBe("本地");
        expect(item?.id).toBe("abc123");
    });

    it("file:// 路径解码后写进 localPath", () => {
        const item = toLegacyItem(base);
        expect((item as any)?.[internalSerializeKey]?.localPath).toBe(
            "/storage/music/晴天.mp3",
        );
    });

    it("目录名含空格/中文时也能解码（不解码会出现「文件不存在」）", () => {
        const item = toLegacyItem({
            ...base,
            url: "file:///storage/my%20music/%E6%AD%8C.mp3",
        });
        expect((item as any)?.[internalSerializeKey]?.localPath).toBe(
            "/storage/my music/歌.mp3",
        );
    });

    it("缺字段有确定默认值，不写 undefined（否则列表渲染会显示 undefined）", () => {
        const item = toLegacyItem({ platform: "本地", id: "x", url: "file:///a.mp3" });
        expect(item?.title).toBe("");
        expect(item?.artist).toBe("");
        expect(item?.album).toBe("");
        expect(item?.duration).toBe(0);
    });

    it("没有 url 直接丢（无法播放的歌不该进表）", () => {
        expect(toLegacyItem({ platform: "本地", id: "x" })).toBeNull();
        expect(toLegacyItem({ platform: "本地", id: "x", url: "" })).toBeNull();
    });
});

describe("toLegacyItems", () => {
    it("批量转换时滤掉无效条目，顺序保持不变", () => {
        const out = toLegacyItems([
            { platform: "本地", id: "1", url: "file:///a.mp3" },
            { platform: "本地", id: "2" },
            { platform: "本地", id: "3", url: "file:///c.mp3" },
        ]);
        expect(out.map(it => it.id)).toEqual(["1", "3"]);
    });

    it("空数组进空数组出", () => {
        expect(toLegacyItems([])).toEqual([]);
    });
});
