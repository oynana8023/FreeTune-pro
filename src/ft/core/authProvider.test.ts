/**
 * 登录能力解析：必须按 supportedMethods 判，不能按 methods 上的 typeof。
 *
 * 回归背景：0.1.2 及以前 methods 里根本没有 loginQrCreate，
 * 账号页 typeof 恒为 false，装了插件也提示「没有登录插件」。
 */
const state: { plugins: { platform: string }[] } = { plugins: [] };

jest.mock("@/compat/pluginManager", () => ({
    __esModule: true,
    default: {
        getByPlatform: (platform: string) =>
            state.plugins.find(p => p.platform === platform),
        getSortedPlugins: () => state.plugins,
    },
}));

import { getAuthProvider, pluginSupportsAuth } from "./authProvider";

function plugin(platform: string, ext: Record<string, any>, declared: string[]) {
    return {
        platform,
        enabled: true,
        methods: {},
        ext,
        supportedMethods: new Set(declared),
    };
}

describe("authProvider", () => {
    beforeEach(() => {
        state.plugins = [];
    });

    it("声明了 loginQrCreate + loginQrPoll 才算能扫码登录", () => {
        state.plugins = [plugin("kg-lite", {}, ["getAuthStatus"])];
        expect(pluginSupportsAuth("kg-lite")).toBe(false);
        state.plugins = [
            plugin("kg-lite", { loginQrCreate: async () => ({}) }, [
                "loginQrCreate",
            ]),
        ];
        expect(pluginSupportsAuth("kg-lite")).toBe(false);
        state.plugins = [
            plugin("kg-lite", {}, ["loginQrCreate", "loginQrPoll"]),
        ];
        expect(pluginSupportsAuth("kg-lite")).toBe(true);
    });

    it("平台别名互通，provider 走 ext 调用", async () => {
        const ext = {
            loginQrCreate: async () => ({ key: "k", qrUrl: "https://qr" }),
            loginQrPoll: async () => ({ status: "success", credential: "c" }),
        };
        state.plugins = [
            plugin("kg-lite", ext, ["loginQrCreate", "loginQrPoll"]),
        ];
        const provider = getAuthProvider("kugou-lite");
        expect(provider?.id).toBe("kg-lite");
        expect(await provider?.qrCreate()).toMatchObject({ key: "k" });
        expect(await provider?.qrPoll("k")).toMatchObject({
            status: "success",
            credential: "c",
        });
    });

    it("没有任何登录插件时返回 null，由 UI 报「没装」", () => {
        expect(getAuthProvider()).toBeNull();
    });
});
