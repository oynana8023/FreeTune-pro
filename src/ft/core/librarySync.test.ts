/**
 * core → legacy 镜像的增量语义
 *
 * 这段决定了「扫描/下载出来的歌会不会在本地音乐页出现」，以及「同一首歌会不会出现两条」。
 * 它是双库并存期最容易被改坏的一段（任何一次去重条件手滑都会造成重复），所以用单测钉住。
 */
// commonConst 顺带引 reanimated（ESM 源码），这里只用到常量，直接给真值
jest.mock("@ft/tokens/commonConst", () => ({
    internalSerializeKey: "$",
    StorageKeys: { LocalMusicSheet: "LocalMusicSheet" },
    localMusicSheetId: "localMusicSheet",
}));

const mockAddMusic = jest.fn();
const mockIsLocalMusic = jest.fn();

// core/localMusic 顶层会拉 rn-fs（ESM 源码），镜像逻辑只需要「已知曲目」这一件事
jest.mock("@/core/localMusic", () => ({ localMusic: { getMusicList: () => [] } }));

jest.mock("@ft/core/localMusicSheet", () => ({
    __esModule: true,
    default: {
        isLocalMusic: (...args: unknown[]) => mockIsLocalMusic(...args),
        addMusic: (...args: unknown[]) => mockAddMusic(...args),
        useMusicList: () => [],
    },
}));
jest.mock("@/core/localMusic/hooks", () => ({ useLocalMusicList: () => [] }));

const { mirrorCoreLibrary } = require("./librarySync") as typeof import("./librarySync");

const coreItem = (id: string, path: string) => ({
    platform: "本地",
    id,
    title: `歌${id}`,
    url: `file://${path}`,
}) as any;

describe("mirrorCoreLibrary", () => {
    beforeEach(() => {
        mockAddMusic.mockReset();
        mockIsLocalMusic.mockReset();
    });

    it("legacy 已有的跳过，只补缺的", () => {
        mockIsLocalMusic.mockReturnValueOnce(true).mockReturnValueOnce(false);
        const added = mirrorCoreLibrary([coreItem("a", "/sd/a.mp3"), coreItem("b", "/sd/b.mp3")]);
        expect(added).toBe(1);
        expect(mockAddMusic).toHaveBeenCalledTimes(1);
        expect((mockAddMusic.mock.calls[0]?.[0] as any[])[0].id).toBe("b");
    });

    it("批量写一次存储，不是逐条写（逐条会让上千首触发上千次序列化）", () => {
        mockIsLocalMusic.mockReturnValue(false);
        mirrorCoreLibrary([coreItem("a", "/sd/a.mp3"), coreItem("b", "/sd/b.mp3"), coreItem("c", "/sd/c.mp3")]);
        expect(mockAddMusic).toHaveBeenCalledTimes(1);
        expect((mockAddMusic.mock.calls[0]?.[0] as any[]).length).toBe(3);
    });

    it("两边完全一致时不写盘，返回 0（调用方可据此跳过刷新）", () => {
        mockIsLocalMusic.mockReturnValue(true);
        const added = mirrorCoreLibrary([coreItem("a", "/sd/a.mp3")]);
        expect(added).toBe(0);
        expect(mockAddMusic).not.toHaveBeenCalled();
    });

    it("空输入直接返回 0，不碰存储", () => {
        expect(mirrorCoreLibrary([])).toBe(0);
        expect(mockAddMusic).not.toHaveBeenCalled();
    });

    it("无法解析本地路径的条目被丢弃，不写进 legacy（否则会出现点了没反应的行）", () => {
        mockIsLocalMusic.mockReturnValue(false);
        const added = mirrorCoreLibrary([
            { platform: "本地", id: "x", title: "无路径" } as any,
            coreItem("b", "/sd/b.mp3"),
        ]);
        expect(added).toBe(1);
        expect((mockAddMusic.mock.calls[0]?.[0] as any[])[0].id).toBe("b");
    });
});
