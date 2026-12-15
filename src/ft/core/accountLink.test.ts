jest.mock("@/compat/pluginManager", () => {
    const plugins = [
        {
            platform: "",
            enabled: true,
            instance: {
                platform: "kugou-lite",
                name: "夏风Pro",
                userVariables: [{ key: "cookie" }],
                supportedMethods: new Set(["loginQrCreate", "loginQrPoll"]),
            },
        },
        {
            platform: "",
            enabled: true,
            instance: {
                platform: "kg-lite",
                name: "酷狗Lite",
                userVariables: [{ key: "cookie" }],
                supportedMethods: new Set<string>(),
            },
        },
        {
            platform: "",
            enabled: true,
            instance: {
                platform: "xf-netease",
                name: "网易",
                userVariables: [{ key: "cookie" }],
                supportedMethods: new Set(["loginQrCreate", "loginQrPoll"]),
            },
        },
    ];
    plugins.forEach(item => {
        item.platform = item.instance.platform;
    });
    return {
        __esModule: true,
        default: {
            getByPlatform: (platform: string) =>
                plugins.find(item => item.platform === platform) ?? null,
            getSortedPlugins: () => plugins,
            getUserVariables: () => ({}) as Record<string, string>,
            setUserVariables: () => undefined,
        },
        useSortedPlugins: () => plugins,
    };
});

jest.mock("@/infra/storage", () => {
    const map = new Map<string, unknown>();
    return {
        getOrCreateMMKV: () => ({}),
        getObject: (_store: unknown, key: string) => map.get(key),
        setObject: (_store: unknown, key: string, value: unknown) => {
            map.set(key, value);
        },
    };
});

import {
    credentialVariables,
    getLinkedPlatforms,
    linkCandidates,
    linkTargets,
    loginFamily,
    setLinkedPlatforms,
} from "./accountLink";

describe("账号 ↔ 插件绑定", () => {
    it("平台写法归一：kugou-lite 与 kg-lite 同族", () => {
        expect(loginFamily("kugou-lite")).toBe("kugou");
        expect(loginFamily("kg-lite")).toBe("kugou");
        expect(loginFamily("xf-netease")).toBe("netease");
    });

    it("默认只回写给当前登录的这个插件，不按厂商名乱撒", () => {
        expect(linkTargets("kugou-lite")).toEqual(["kugou-lite"]);
    });

    it("同族候选里跨平台被排除（网易插件不出现在酷狗账号的候选里）", () => {
        const candidates = linkCandidates("kugou-lite").map(item => item.platform);
        expect(candidates).toEqual(["kg-lite"]);
    });

    it("手动勾选后才多推，且跨族勾选会被滤掉", () => {
        setLinkedPlatforms("kugou-lite", ["kg-lite", "xf-netease"]);
        expect(getLinkedPlatforms("kugou-lite")).toEqual(["kg-lite"]);
        expect(linkTargets("kugou-lite")).toEqual(["kugou-lite", "kg-lite"]);
    });

    it("凭据按声明变量名写：cookie 收 k=v 串，token 收 token 值", () => {
        const vars = credentialVariables(
            JSON.stringify({ token: "tk", userid: "42", dfid: "d" }),
            "kugou-lite",
        );
        expect(vars.cookie).toBe("token=tk; userid=42; dfid=d");
        expect(vars.token).toBeUndefined();
    });
});
