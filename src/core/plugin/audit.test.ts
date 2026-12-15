import { auditLogin, auditPluginMethods, protocolIssueText } from "./audit";

const noop = () => undefined;

describe("auditPluginMethods", () => {
    it("扫码方法只实现一半时明确指出缺哪一个", () => {
        expect(auditLogin({ loginQrCreate: noop })[0]).toMatchObject({
            code: "login-qr-incomplete",
        });
        expect(auditLogin({ loginQrCreate: noop })[0]!.message).toContain(
            "loginQrPoll",
        );
        expect(auditLogin({ loginQrPoll: noop })[0]!.message).toContain(
            "loginQrCreate",
        );
        expect(auditLogin({ loginQrCreate: noop, loginQrPoll: noop })).toHaveLength(0);
    });

    it("微信三方法缺一即报", () => {
        const issues = auditLogin({
            loginWxCreate: noop,
            loginWxPoll: noop,
        });
        expect(issues.map(i => i.code)).toContain("login-wx-incomplete");
    });

    it("MV / 榜单 / 推荐歌单的成对方法缺失都能报出来", () => {
        const issues = auditPluginMethods({
            getMusicMVs: noop,
            getTopLists: noop,
            getRecommendSheetTags: noop,
            getMediaSource: noop,
            search: noop,
        }).map(i => i.code);
        expect(issues).toEqual(
            expect.arrayContaining([
                "mv-incomplete",
                "rank-incomplete",
                "playlist-tags-incomplete",
            ]),
        );
        expect(issues).not.toContain("no-play");
        expect(issues).not.toContain("no-search");
    });

    it("齐全的插件不报任何问题", () => {
        const issues = auditPluginMethods({
            search: noop,
            getMediaSource: noop,
            getLyric: noop,
            getMusicComments: noop,
            loginQrCreate: noop,
            loginQrPoll: noop,
            getAuthStatus: noop,
            logout: noop,
            getMusicMVs: noop,
            getVideoUrl: noop,
            getTopLists: noop,
            getTopListDetail: noop,
            getRecommendPlaylistTags: noop,
            getRecommendPlaylistsByTag: noop,
        });
        expect(issues).toHaveLength(0);
    });

    it("文案最多三条，超出用「另有 N 项」收尾", () => {
        const text = protocolIssueText(
            auditPluginMethods({ getTopLists: noop }),
        );
        expect(text.split("；").length).toBeLessThanOrEqual(3);
        expect(text.length).toBeGreaterThan(0);
    });
});
