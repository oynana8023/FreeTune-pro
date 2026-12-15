import { compareVersion, extractRelease, parseVersion } from "./appUpdate";

describe("appUpdate", () => {
    it("解析版本号与预发布标记", () => {
        expect(parseVersion("v0.1.0").parts).toEqual([0, 1, 0]);
        expect(parseVersion("0.0.84").parts).toEqual([0, 0, 84]);
        expect(parseVersion("v1.2.0-beta.3").prerelease).toBe("beta.3");
    });

    it("比较版本号", () => {
        expect(compareVersion("0.1.0", "0.0.84")).toBe(1);
        expect(compareVersion("0.0.84", "0.0.84")).toBe(0);
        expect(compareVersion("v0.0.9", "0.0.84")).toBe(-1);
        expect(compareVersion("1.0.0-beta", "1.0.0")).toBe(-1);
        expect(compareVersion("1.0.0", "1.0.0")).toBe(0);
        expect(compareVersion("0.2", "0.2.0")).toBe(0);
    });

    it("归一 Release json，异常数据返回 null", () => {
        const release = extractRelease({
            tag_name: "v0.1.0",
            name: "",
            html_url: "https://github.com/x/y/releases/tag/v0.1.0",
            body: "修了什么",
        });
        expect(release).toMatchObject({ version: "0.1.0", tag: "v0.1.0" });
        expect(release?.name).toBe("v0.1.0");
        expect(extractRelease({ tag_name: "" })).toBeNull();
        expect(extractRelease(null)).toBeNull();
        expect(extractRelease({ tag_name: "nightly" })).toBeNull();
    });
});
