/**
 * 账号桥的「插件优先、内置兜底」单测。
 * 只验证分流逻辑：插件方法存在就必须走插件；不存在必须回落，不能两边都调。
 */
const mockMethods: Record<string, any> = {};
jest.mock("@/compat/pluginManager", () => ({
    __esModule: true,
    default: {
        getByPlatform: () => ({ methods: mockMethods }),
    },
}));

jest.mock("./api", () => ({
    __esModule: true,
    wxQrCreate: jest.fn(async () => ({ uuid: "legacy-uuid", content: "legacy-content" })),
    wxQrPoll: jest.fn(async () => ({ code: 408 })),
    wxLogin: jest.fn(async () => ({ token: "legacy-token", userid: "1" })),
    fetchAccount: jest.fn(async () => ({ userid: "1", nickname: "legacy", vipType: 0, vipEndTime: 0 })),
    dailyCheckIn: jest.fn(async () => ({ date: "2026-01-01", ok: true, message: "legacy", at: 1 })),
}));

import { dailyCheckIn, fetchAccount, usingPluginAuth, wxLogin, wxQrCreate, wxQrPoll } from "./accountBridge";
import * as legacy from "./api";


describe("accountBridge", () => {
    beforeEach(() => {
        for (const key of Object.keys(mockMethods)) delete mockMethods[key];
        jest.clearAllMocks();
    });

    it("插件没有方法时全部回落内置实现", async () => {
        expect(usingPluginAuth()).toBe(false);
        expect(await wxQrCreate()).toEqual({ uuid: "legacy-uuid", content: "legacy-content" });
        expect((await wxQrPoll("u")).code).toBe(408);
        expect((await wxLogin("c")).token).toBe("legacy-token");
        expect((await fetchAccount())?.nickname).toBe("legacy");
        expect((await dailyCheckIn()).message).toBe("legacy");
    });

    it("插件方法存在时走插件，内置实现一次都不该被调", async () => {
        mockMethods.loginWxCreate = async () => ({ uuid: "plugin-uuid", content: "plugin-content" });
        mockMethods.loginWxPoll = async () => ({ code: 405, wxCode: "wxcode" });
        mockMethods.loginByWx = async () => ({ token: "plugin-token", userid: 42 });
        mockMethods.getAccountInfo = async () => ({
            userid: "42",
            nickname: "plugin",
            vipType: 1,
            vipEndTime: 0,
        });
        mockMethods.checkIn = async () => ({ date: "2026-01-01", ok: true, message: "plugin", at: 1 });

        expect(usingPluginAuth()).toBe(true);
        expect(await wxQrCreate()).toEqual({ uuid: "plugin-uuid", content: "plugin-content" });
        expect(await wxQrPoll("u")).toEqual({ code: 405, wxCode: "wxcode" });
        expect((await wxLogin("c")).userid).toBe("42");
        expect((await fetchAccount())?.nickname).toBe("plugin");
        expect((await dailyCheckIn()).message).toBe("plugin");

        expect(legacy.wxQrCreate).not.toHaveBeenCalled();
        expect(legacy.wxQrPoll).not.toHaveBeenCalled();
        expect(legacy.wxLogin).not.toHaveBeenCalled();
        expect(legacy.fetchAccount).not.toHaveBeenCalled();
        expect(legacy.dailyCheckIn).not.toHaveBeenCalled();
    });

    it("插件返回空值时明确报错，不静默返回空对象", async () => {
        mockMethods.loginWxCreate = async () => ({});
        await expect(wxQrCreate()).rejects.toThrow("插件没有返回微信二维码");
        mockMethods.loginByWx = async () => ({});
        await expect(wxLogin("c")).rejects.toThrow("插件没有返回登录 token");
    });
});
