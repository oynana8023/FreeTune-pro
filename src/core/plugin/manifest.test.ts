import { isJsonSource, parsePluginUrls, resolveEntryUrl } from "./manifest";

describe("manifest", () => {
    it("后缀判定要忽略 query 与 fragment", () => {
        expect(isJsonSource("https://a/b/manifest.json?x=1")).toBe(true);
        expect(isJsonSource("https://a/b/manifest.json#top")).toBe(true);
        expect(isJsonSource("https://a/b/plugin.js")).toBe(false);
    });

    it("schema 2 清单里的相对 file 按清单目录拼成绝对地址", () => {
        const urls = parsePluginUrls(
            JSON.stringify({
                schema: 2,
                packages: [{ file: "plugins/kg.js" }, { url: "https://cdn/x.js" }],
            }),
            "https://host/o/r/sources/plugins/manifest.json",
        );
        expect(urls).toEqual([
            "https://host/o/r/sources/plugins/plugins/kg.js",
            "https://cdn/x.js",
        ]);
    });

    it("老格式 plugins[].url 也认", () => {
        expect(
            parsePluginUrls(
                JSON.stringify({ plugins: [{ url: "net.js" }] }),
                "https://host/plugins/manifest.json",
            ),
        ).toEqual(["https://host/plugins/net.js"]);
    });

    it("不是 JSON / 没有清单字段 → null；空数组合法 → []", () => {
        expect(parsePluginUrls("console.log(1)")).toBeNull();
        expect(parsePluginUrls('{"foo":1}')).toBeNull();
        expect(parsePluginUrls('{"packages":[]}')).toEqual([]);
    });

    it("绝对地址与 data: 原样返回，缺 baseUrl 时保留相对写法", () => {
        expect(resolveEntryUrl("https://a/b.js", "https://h/x")).toBe("https://a/b.js");
        expect(resolveEntryUrl("data:text/js,1")).toBe("data:text/js,1");
        expect(resolveEntryUrl("rel.js")).toBe("rel.js");
    });
});
