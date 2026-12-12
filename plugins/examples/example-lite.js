/**
 * FreeTune 示例插件（协议 v2）——给外部作者照着改的骨架
 *
 * 这不是一个能联网的真实音源，所有数据都是本地静态的，只为演示结构：
 *   - 声明 platform / version / vendors
 *   - 实现搜索 + 取链（让 App 认为它是可播放的）
 *   - 登录四方法留空示例（需要登录的源照这个写）
 *
 * 自测：
 *   npm run check:plugin -- plugins/examples/example-lite.js
 */
const DEMO_TRACKS = [
    {
        id: "demo:track-1",
        title: "示例歌曲 A",
        artist: "示例歌手",
        album: "示例专辑",
        duration: 180,
        artwork: "https://example.com/cover-a.jpg",
    },
    {
        id: "demo:track-2",
        title: "示例歌曲 B",
        artist: "示例歌手",
        album: "示例专辑",
        duration: 200,
        artwork: "https://example.com/cover-b.jpg",
    },
];

function toMusicItem(track) {
    return {
        ...track,
        // platform 由 App 统一改写，这里填自己的标识即可
        platform: "example-lite",
        source: "example",
    };
}

module.exports = {
    platform: "example-lite",
    version: "1.0.0",
    name: "示例插件",
    author: "your-name",
    supportedSearchType: ["music"],
    defaultSearchType: "music",

    vendors: [
        {
            id: "example",
            name: "示例平台",
            priority: 1,
            abilities: {
                search: 1,
                play: 1,
                lyric: 1,
                comment: 0,
                mv: 0,
                rank: 0,
                sheet: 0,
                album: 0,
                artist: 0,
                login: "none",
            },
        },
    ],

    async search(query, page = 1) {
        const keyword = String(query || "").trim().toLowerCase();
        const hit = DEMO_TRACKS.filter(
            t =>
                !keyword ||
                t.title.toLowerCase().includes(keyword) ||
                t.artist.toLowerCase().includes(keyword),
        );
        return {
            isEnd: true,
            data: page === 1 ? hit.map(toMusicItem) : [],
        };
    },

    async getMediaSource(musicItem) {
        // 真实实现：按 musicItem.id 去自己的接口换直链，注意链接可能带签名、会过期
        // 示例返回一个固定地址，仅用于结构演示
        if (!musicItem?.id) {
            throw new Error("缺少曲目标识");
        }
        return {
            url: `https://example.com/audio/${encodeURIComponent(
                String(musicItem.id),
            )}.mp3`,
        };
    },

    async getLyric(musicItem) {
        if (!musicItem?.id) {
            return null;
        }
        return {
            rawLrc: "[00:00.000]示例歌词第一句\n[00:05.000]示例歌词第二句",
        };
    },

    // —— 可选：需要登录的源照下面四个方法实现；不需要就整段删掉 ——
    // async getAuthStatus() {
    //     return { loggedIn: false };
    // },
    // async loginQrCreate() {
    //     return { key: "demo-key", qrImage: "https://example.com/qr.png" };
    // },
    // async loginQrPoll(key) {
    //     return { status: "waiting" };
    // },
    // async logout() {},
};
