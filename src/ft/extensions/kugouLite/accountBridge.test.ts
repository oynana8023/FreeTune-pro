/**
 * 账号桥单测：只走插件。
 *
 * 旧的「插件优先、内置兜底」分流已经删掉（内置 api 那套 900 行实现同步删除），
 * 所以这里要钉住的新契约是：插件没装/没方法时**明确报错**，绝不静默走别的路径。
 */
/**
 * 真实的插件实体长这样：`methods` 是协议归口（永远不含登录），
 * 登录/签到在扩展面 `ext`，能力声明在 `supportedMethods`。
 * 测试必须按这个形状造夹具，否则又会把「typeof 包装器」当能力证据。
 */
const mockExt: Record<string, any> = {};
const mockMethods: Record<string, any> = {};

function mockPlugin() {
    return {
        platform: "kugou-lite",
        enabled: true,
        methods: mockMethods,
        ext: mockExt,
        get supportedMethods() {
            return new Set(Object.keys(mockExt));
        },
    };
}

jest.mock("@/compat/pluginManager", () => ({
    __esModule: true,
    default: {
        getByPlatform: () => (Object.keys(mockExt).length ? mockPlugin() : undefined),
        getSortedPlugins: () => (Object.keys(mockExt).length ? [mockPlugin()] : []),
    },
}));

jest.mock("./api", () => ({
    __esModule: true,
    readCookie: jest.fn(() => null),
    saveCheckIn: jest.fn(),
    lastCheckIn: jest.fn(() => null),
}));

import {
    dailyCheckIn,
    fetchAccount,
    getAuthStatus,
    qrCapability,
    qrCreate,
    qrPoll,
    qrUnavailableText,
    usingPluginAuth,
    wxLogin,
    wxQrCreate,
    wxQrPoll,
} from "./accountBridge";

const methods = mockExt as Record<string, any>;

describe("accountBridge（插件单实现）", () => {
    beforeEach(() => {
        for (const key of Object.keys(methods)) delete methods[key];
        jest.clearAllMocks();
    });

    it("只要能扫码（创建+轮询）就算支持登录，不再要求自检/退出", () => {
        expect(usingPluginAuth()).toBe(false);
        methods.loginQrCreate = async () => ({});
        expect(usingPluginAuth()).toBe(false);
        methods.loginQrPoll = async () => ({});
        expect(usingPluginAuth()).toBe(true);
    });

    it("插件缺能力时明确报「未提供」，不再按版本号拦", async () => {
        // 一个方法都没有：先报「没有已启用的酷狗插件」，不说成「插件缺某个方法」
        await expect(wxQrCreate()).rejects.toThrow("没有已启用的酷狗插件");
        methods.getAuthStatus = async () => ({ hasToken: false });
        await expect(wxQrCreate()).rejects.toThrow("未提供微信扫码");
        await expect(wxLogin("c")).rejects.toThrow("未提供微信登录");
        await expect(dailyCheckIn()).rejects.toThrow("未提供签到");
        // 没有 getAuthStatus 时按「未知」返回，不抛错
        await expect(getAuthStatus()).resolves.toEqual({
            hasToken: false,
            tokenLength: 0,
        });
    });

    it("插件齐全时按插件返回，设备号一并带回", async () => {
        methods.loginWxCreate = async () => ({ uuid: "u1", content: "c1" });
        methods.loginWxPoll = async () => ({ code: 405, wxCode: "wxcode" });
        methods.loginByWx = async () => ({
            token: "plugin-token",
            userid: 42,
            dfid: "D1",
            mid: "M1",
        });
        methods.getAccountInfo = async () => ({
            userid: "42",
            nickname: "plugin",
            vipType: 1,
            vipEndTime: 0,
        });
        methods.checkIn = async () => ({ date: "2026-01-01", ok: true, message: "plugin", at: 1 });
        methods.getAuthStatus = async () => ({ hasToken: true, tokenLength: 64, source: "session" });

        expect(await wxQrCreate()).toEqual({ uuid: "u1", content: "c1" });
        expect(await wxQrPoll("u")).toEqual({ code: 405, wxCode: "wxcode" });
        const login = await wxLogin("c");
        expect(login.token).toBe("plugin-token");
        expect(login.dfid).toBe("D1");
        expect(login.mid).toBe("M1");
        expect((await fetchAccount())?.nickname).toBe("plugin");
        expect((await dailyCheckIn()).message).toBe("plugin");
        expect(await getAuthStatus()).toEqual({
            hasToken: true,
            tokenLength: 64,
            source: "session",
            dfid: undefined,
        });
    });

    it("插件返回空值时明确报错，不静默返回空对象", async () => {
        methods.loginWxCreate = async () => ({});
        await expect(wxQrCreate()).rejects.toThrow("插件没有返回微信二维码");
        methods.loginByWx = async () => ({});
        await expect(wxLogin("c")).rejects.toThrow("插件没有返回登录 token");
    });
    it("扫码能力分层：缺 create / 缺 poll 各自报错，不再统一说「没装插件」", async () => {
        expect(qrCapability()).toEqual({ state: "no-plugin", platform: null });
        methods.getAuthStatus = async () => ({ hasToken: false });
        expect(qrCapability()).toEqual({
            state: "no-create",
            platform: "kugou-lite",
        });
        await expect(qrCreate()).rejects.toThrow("缺 loginQrCreate");

        methods.loginQrCreate = async () => ({ key: "k1", qrUrl: "https://qr" });
        expect(qrCapability()).toEqual({
            state: "no-poll",
            platform: "kugou-lite",
        });
        await expect(qrCreate()).rejects.toThrow("缺 loginQrPoll");

        methods.loginQrPoll = async () => ({ status: "waiting" });
        expect(qrCapability()).toEqual({
            state: "ready",
            platform: "kugou-lite",
        });
        expect(qrUnavailableText("no-poll", "kg-lite")).toContain("loginQrPoll");
        expect(qrUnavailableText("no-plugin")).toContain("先装");
    });

    it("扫码创建兼容文本链接与图片二维码两种票据", async () => {
        methods.loginQrCreate = async () => ({
            key: "k1",
            qrUrl: "https://qr.example/x",
            qrImage: "data:image/png;base64,AAA",
        });
        methods.loginQrPoll = async () => ({ status: "waiting" });
        const ticket = await qrCreate();
        expect(ticket).toEqual({
            key: "k1",
            content: "https://qr.example/x",
            image: "data:image/png;base64,AAA",
        });

        methods.loginQrPoll = async () => ({
            status: "success",
            credential: '{"token":"t","userid":"1"}',
        });
        expect(await qrPoll("k1")).toEqual({
            status: "success",
            credential: '{"token":"t","userid":"1"}',
        });
    });

    it("插件只给 qrImage 时不返回空 content", async () => {
        methods.loginQrCreate = async () => ({
            key: "k2",
            qrImage: "https://img.example/qr.png",
        });
        methods.loginQrPoll = async () => ({ status: "waiting" });
        const ticket = await qrCreate();
        expect(ticket.content).toBe("");
        expect(ticket.image).toBe("https://img.example/qr.png");
    });
});
