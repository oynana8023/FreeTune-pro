import { mirrorMemoryKey, readMirrorMemory } from "./githubMirror";

describe("mirrorMemory", () => {
    it("按 owner/repo/branch 生成记忆键", () => {
        expect(
            mirrorMemoryKey(
                "https://raw.githubusercontent.com/oynana8023/FreeTune-pro/sources/plugins/manifest.json",
            ),
        ).toBe("oynana8023/FreeTune-pro/sources");
        expect(
            mirrorMemoryKey(
                "https://github.com/oynana8023/FreeTune-pro/blob/sources/plugins/manifest.json",
            ),
        ).toBe("oynana8023/FreeTune-pro/sources");
        expect(mirrorMemoryKey("https://gitee.com/a/b/raw/master/x.json")).toBe(
            "",
        );
    });

    it("未过期命中、过期不命中", () => {
        const map = { k: { host: "gh-proxy.com", ts: 1_000 } };
        expect(readMirrorMemory(map, "k", 1_000 + 60_000)).toBe(
            "gh-proxy.com",
        );
        // 7 天后再用就作废
        expect(
            readMirrorMemory(map, "k", 1_000 + 8 * 24 * 3600 * 1000),
        ).toBe("");
        expect(readMirrorMemory(map, "missing")).toBe("");
        expect(readMirrorMemory(null, "k")).toBe("");
    });
});
