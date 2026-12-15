/**
 * FreeTune 音源分包 · QQ音乐（platform: xf-qq）
 *
 * 分区约定：本文件只做 QQ 音乐，账号只属于 QQ，不与其他音源共用代码/状态/缓存键。
 *
 * 实测口径（2026-12，逐条 curl 验证）：
 *   搜索    c.y.qq.com/soso/fcgi-bin/client_search_cp（t=8 专辑）
 *   曲目    u.y.qq.com/cgi-bin/musicu.fcg POST：pf_song_detail_svr / get_song_detail_yqq
 *   取链    同上：vkey.GetVkeyServer / CgiGetVkey → req.data.midurlinfo[0].purl（空=付费）
 *   歌词    c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=&format=json&nobase64=1
 *   评论    c.y.qq.com/base/fcgi-bin/fcg_global_comment_h5.fcg?cid=205360772&reqtype=2&biztype=2&topid=<songid>
 *   榜单    fcg_myqq_toplist.fcg ＋ fcg_v8_toplist_cp.fcg
 *   歌单    fcg_get_diss_by_tag.fcg（分类）＋ fcg_ucc_getcdinfo_byids_cp.fcg（内容，JSONP）
 *   专辑    fcg_v8_album_detail_cp.fcg
 *
 * 登录：QQ 扫码必须先把「二维码图片」画出来再轮询 qrsig，而 App 的账号页只会把
 * qrUrl/qrImage 当字符串生成二维码，画不了图片 → 本包先走 **Cookie 登录**（能立刻可用），
 * 微信/QQ 扫码四方法等 App 支持「图片二维码」后再补。能力矩阵里 login 写 cookie，
 * 不写 qr，避免账号页显示点了没反应的按钮。
 *
 * 未声明 MV：music.mv.UrlInfo / GetMvUrl 当前返回 500003，硬声明只会让入口点了报错。
 */
const axios = require("axios");

const PLATFORM = "xf-qq";
const UA =
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const PAGE = 20;
const HOST = "https://c.y.qq.com";
const SEARCH_HOST = "https://shc.y.qq.com";
const MU = "https://u.y.qq.com/cgi-bin/musicu.fcg";
const OFFICIAL_RANK_RE = /飙升|热歌|新歌|流行|原创|巅峰/;

const cache = new Map();
function cached(key, ttl, fn) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.t < ttl) return hit.v;
    return Promise.resolve(fn()).then((v) => {
        cache.set(key, { t: Date.now(), v });
        return v;
    });
}

function err(message, code) {
    const e = new Error(message);
    e.code = code;
    return e;
}

function userCookie() {
    try {
        if (typeof env === "undefined" || !env) return "";
        const vars = env.getUserVariables ? env.getUserVariables() : env.userVariables;
        return String((vars && vars.cookie) || "").trim();
    } catch (e) {
        return "";
    }
}

function parseCookies(str) {
    const out = {};
    String(str || "")
        .split(/;\s*/)
        .forEach((pair) => {
            const i = pair.indexOf("=");
            if (i > 0) out[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
        });
    return out;
}

/** 登录后的 uin（QQ Cookie 里是 o0xxxx 形态，接口要纯数字） */
function loginUin() {
    const jar = parseCookies(userCookie());
    const raw = jar.uin || jar.p_uin || "";
    const digits = String(raw).replace(/^o0*/, "");
    return /^\d+$/.test(digits) ? digits : "0";
}

async function http(url, opts = {}) {
    const headers = Object.assign(
        { "User-Agent": UA, Referer: "https://y.qq.com/" },
        opts.headers || {},
    );
    const ck = userCookie();
    if (ck) headers.Cookie = ck;
    let res;
    try {
        res = await axios({
            url,
            method: opts.method || "GET",
            params: opts.params,
            headers,
            timeout: opts.timeout || 8000,
            validateStatus: () => true,
            responseType: opts.text ? "text" : "json",
        });
    } catch (e) {
        throw err("网络不稳定，稍后再试", "NETWORK_ERROR");
    }
    if (res.status === 404) throw err("资源不存在", "NOT_FOUND");
    if (res.status === 429) throw err("请求太频繁，被源站限流", "RATE_LIMITED");
    if (res.status !== 200) throw err(`接口返回 ${res.status}`, "NETWORK_ERROR");
    let d = res.data;
    if (typeof d === "string") {
        const obj = stripJsonp(d);
        d = obj === null ? d : obj;
    }
    return d;
}

async function musicu(payload) {
    const body = Object.assign(
        { comm: { ct: 24, cv: 4747474, platform: "y.qq.json", uin: loginUin() } },
        payload,
    );
    const headers = { "User-Agent": UA, Referer: "https://y.qq.com/", "Content-Type": "application/json" };
    const ck = userCookie();
    if (ck) headers.Cookie = ck;
    let res;
    try {
        res = await axios({
            url: MU,
            method: "POST",
            data: body,
            headers,
            timeout: 8000,
            validateStatus: () => true,
        });
    } catch (e) {
        throw err("网络不稳定，稍后再试", "NETWORK_ERROR");
    }
    if (res.status !== 200) throw err(`接口返回 ${res.status}`, "NETWORK_ERROR");
    return res.data || {};
}

function stripJsonp(text) {
    const s = String(text || "").trim();
    const i = s.indexOf("{");
    const j = s.lastIndexOf("}");
    if (i >= 0 && j > i) {
        try {
            return JSON.parse(s.slice(i, j + 1));
        } catch (e) {
            return null;
        }
    }
    return null;
}

function guid() {
    let s = Date.now().toString(16);
    while (s.length < 32) s += Math.floor(Math.random() * 16).toString(16);
    return s.slice(0, 32);
}

function albumCover(mid) {
    return mid ? `https://y.gtimg.cn/music/photo_new/T002R300x300M000${mid}.jpg` : "";
}

/** songinfo / 搜索结果 / 歌单行 三种形状统一拍平 */
function unwrap(s) {
    let t = s || {};
    if (t.data && typeof t.data === "object" && (t.data.track_info || t.data.songid || t.data.songmid || t.data.songname)) {
        t = t.data;
    }
    if (t.track_info) t = t.track_info;
    if (t.info && typeof t.info === "object" && (t.info.track_info || t.info.songid || t.info.songmid)) {
        t = t.info.track_info || t.info;
    }
    return t;
}

function songToItem(s) {
    const t = unwrap(s);
    const singers = t.singer || t.ar || [];
    const artist = Array.isArray(singers)
        ? singers.map((x) => x.name || x.singer_name || "").filter(Boolean).join("、")
        : String(t.singername || "");
    const songid = t.songid || t.id || 0;
    const songmid = t.songmid || t.mid || "";
    const albummid = t.albummid || (t.album && (t.album.mid || t.album.pmid)) || "";
    const pay = t.pay || {};
    const payType = pay.payplay || pay.pay_play || pay.payplay_media || 0 ? 1 : 0;
    const mv = t.mv || {};
    return {
        id: `${PLATFORM}:${songid}`,
        platform: PLATFORM,
        rawId: String(songid),
        rawMid: songmid,
        title: t.songname || t.name || "",
        artist,
        album: t.albumname || (t.album && t.album.name) || "",
        artwork: albumCover(albummid),
        duration: Math.round(t.interval || t.dt || 0),
        payType,
        mvId: mv.id || 0,
    };
}

function albumToItem(a) {
    const src = a || {};
    const albumid = src.albumID || src.albumid || src.album_id || 0;
    const albummid = src.albumMID || src.albummid || src.album_mid || "";
    return {
        id: `${PLATFORM}-al:${albummid || albumid}`,
        platform: PLATFORM,
        rawId: String(albummid || albumid),
        title: src.albumName || src.albumname || "",
        artist:
            src.singerName ||
            src.singername ||
            (src.singer_list || []).map((x) => x.name || x.singer_name).join("、"),
        artwork: albumCover(albummid),
        worksNum: src.songnum || src.song_num || src.total_num || 0,
        description: String(src.publicTime || src.pub_time || src.pubtime || src.publish_time || "").slice(0, 10),
    };
}

function playlistToItem(d) {
    const src = d || {};
    return {
        id: `${PLATFORM}-pl:${src.dissid}`,
        platform: PLATFORM,
        rawId: String(src.dissid),
        title: src.dissname || "",
        artist: (src.creator && (src.creator.name || src.creator.nickname)) || src.nickname || "",
        artwork: src.logo || src.imgurl || src.picurl || src.coveradurl || "",
        worksNum: src.songnum || src.song_count || (src.songlist || []).length,
        description: src.introduction || src.desc || (src.listennum ? `播放 ${src.listennum}` : ""),
    };
}

function idOf(item) {
    const raw =
        (item && item.rawId) ||
        String((item && item.id) || "")
            .replace(new RegExp(`^${PLATFORM}-(?:al|pl|rank):`), "")
            .replace(new RegExp(`^${PLATFORM}:`), "");
    return String(raw || "");
}

function midOf(item) {
    return String((item && item.rawMid) || "");
}

function paginate(list, page, size = PAGE) {
    const p = Math.max(1, Number(page) || 1);
    const start = (p - 1) * size;
    return { isEnd: start + size >= list.length, data: list.slice(start, start + size) };
}

function pickUrl(text) {
    return (String(text || "").match(/https?:\/\/[^\s"']+/) || [""])[0].replace(/[),.。，！!？?"'』」]+$/, "");
}

async function songDetail(item) {
    const id = idOf(item);
    const mid = midOf(item);
    const d = await musicu({
        songinfo: {
            module: "music.pf_song_detail_svr",
            method: "get_song_detail_yqq",
            param: { song_mid: mid || "", song_id: /^\d+$/.test(id) ? Number(id) : 0 },
        },
    });
    const root = (d.songinfo && d.songinfo.data) || d.data || d;
    return root;
}

async function playlistDiss(disstid) {
    const d = await http(`${HOST}/qzone-music/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg`, {
        params: { disstid, type: 1, json: 1, utf8: 1, onlysong: 0 },
    });
    const obj = typeof d === "string" ? stripJsonp(d) : d;
    const cd = (obj && ((obj.cdlist || [])[0])) || {};
    return {
        meta: {
            id: `${PLATFORM}-pl:${disstid}`,
            title: cd.dissname || "",
            artwork: cd.logo || "",
            worksNum: (cd.songlist || []).length || cd.songnum || 0,
            description: cd.desc || cd.introduction || "",
            artist: cd.nickname || "",
        },
        songs: (cd.songlist || []).map(songToItem),
    };
}

async function albumTracks(albummid, songnum) {
    const d = await http(`${HOST}/v8/fcg-bin/fcg_v8_album_detail_cp.fcg`, {
        params: { albummid, format: "json", songnum: songnum || 100 },
    });
    const root = d.data || d;
    let rows = [];
    if (Array.isArray(root.getSongInfo)) rows = root.getSongInfo;
    else if (root.getSongInfo && Array.isArray(root.getSongInfo.data)) rows = root.getSongInfo.data;
    else rows = root.list || root.songlist || [];
    const album = root.album || {};
    return {
        meta: {
            id: `${PLATFORM}-al:${albummid}`,
            title: album.name || album.albumName || "",
            artwork: albumCover(albummid),
            worksNum: rows.length,
            description: album.desc || "",
            artist: (album.singer_list || []).map((x) => x.name).join("、"),
        },
        songs: rows.map(songToItem),
    };
}

module.exports = {
    platform: PLATFORM,
    version: "1.0.0",
    name: "QQ音乐音源（夏风分包）",
    author: "夏风Pro",
    description:
        "QQ音乐：搜索（歌曲/专辑/歌单）/Cookie 登录取会员链/歌词/评论/官方榜与特色榜/歌单分类/专辑/链接导入",
    defaultSearchType: "music",
    supportedSearchType: ["music", "album"],
    userVariables: [
        {
            key: "cookie",
            name: "QQ音乐 Cookie",
            hint: "在 y.qq.com 网页登录后复制整段 Cookie（至少含 uin、qm_keystream）；不填只能听免费歌",
        },
    ],
    abilities: ["搜索", "播放", "歌词", "评论", "榜单", "歌单", "专辑", "登录", "导入"],
    vendors: [
        {
            id: "qq",
            name: "QQ音乐",
            priority: 3,
            abilities: {
                search: 1,
                play: 1,
                lyric: 1,
                comment: 1,
                mv: 0,
                rank: 1,
                sheet: 1,
                album: 1,
                artist: 0,
                login: "cookie",
            },
        },
    ],

    /* ------------------------------ 登录 ------------------------------ */

    async getAuthStatus() {
        const jar = parseCookies(userCookie());
        if (!jar.qm_keystream && !jar.uin && !jar.p_uin) return { loggedIn: false };
        return { loggedIn: true };
    },

    async logout() {
        // 凭据由 App 落盘/清除，插件侧无本地状态
    },

    /* ------------------------------ 搜索 ------------------------------ */

    async search(query, page = 1, type = "music") {
        const kw = String(query || "").trim();
        if (!kw) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const common = { w: kw, format: "json", p, n: PAGE, cr: 1, platform: "yqq" };
        if (type === "album") {
            const d = await http(`${HOST}/soso/fcgi-bin/client_search_cp`, {
                params: Object.assign({}, common, { t: 8 }),
            });
            const albums = (((d.data || {}).album) || {}).list || [];
            return { isEnd: albums.length < PAGE, data: albums.map(albumToItem) };
        }
        // 歌单搜索：client_search_cp 已不再返回 disslist（实测 t=2 / remoteplace 都只回 song），
        // 所以不声明 sheet；歌单入口走「推荐歌单」分类，不假装能搜。
        if (type !== "music") return { isEnd: true, data: [] };
        const d = await http(`${SEARCH_HOST}/soso/fcgi-bin/search_for_qq_cp`, { params: common });
        const songs = (((d.data || {}).song) || {}).list || [];
        return { isEnd: songs.length < PAGE, data: songs.map(songToItem) };
    },

    /* ------------------------------ 播放 ------------------------------ */

    async getMediaSource(musicItem, quality) {
        let mid = midOf(musicItem);
        if (!mid) {
            const root = await songDetail(musicItem);
            mid = midOf(songToItem(root));
        }
        if (!mid) throw err("曲目信息不完整，重新搜索/导入试试", "PLUGIN_ERROR");
        const uin = loginUin();
        const g = guid();
        const d = await musicu({
            comm: { ct: 6, cv: 80600, guid: g, uin },
            req: {
                module: "vkey.GetVkeyServer",
                method: "CgiGetVkey",
                param: {
                    guid: g,
                    songmid: [mid],
                    songtype: [0],
                    uin,
                    loginflag: uin === "0" ? 0 : 1,
                    platform: "20",
                },
            },
        });
        const req = d.req || {};
        const row = ((req.data || {}).midurlinfo || [])[0] || {};
        if (!row.purl) {
            throw err(
                uin === "0"
                    ? "这首歌需要付费或会员（在插件变量里填 QQ Cookie 后再试）"
                    : "当前 QQ 账号拿不到这首歌的直链（版权/会员限制）",
                "AUTH_REQUIRED",
            );
        }
        const sip = ((req.data || {}).sip) || [];
        const base = sip[0] || "https://dl.stream.qqmusic.qq.com/";
        return {
            url: String(row.purl).indexOf("http") === 0 ? row.purl : `${base}${row.purl}`,
            headers: { "User-Agent": UA, Referer: "https://y.qq.com/" },
            quality: quality === "low" ? "standard" : "high",
            size: row.size ? Number(row.size) : undefined,
            maxAge: 300,
            originSource: "tencent",
        };
    },

    async getMusicInfo(musicItem) {
        const id = idOf(musicItem);
        const mid = midOf(musicItem);
        if (!mid && !/^\d+$/.test(id)) return null;
        const root = await songDetail(musicItem);
        const item = songToItem(root);
        return item.title ? item : null;
    },

    /* ------------------------------ 歌词 ------------------------------ */

    async getLyric(musicItem) {
        let mid = midOf(musicItem);
        if (!mid) {
            const root = await songDetail(musicItem);
            mid = midOf(songToItem(root));
        }
        if (!mid) return null;
        // 只有「请求失败」抛错；接口通但 lyric 为空 → null（App 记为「该平台没这首的词」）
        const d = await http(`${HOST}/lyric/fcgi-bin/fcg_query_lyric_new.fcg`, {
            params: { songmid: mid, format: "json", nobase64: 1, g_tk: 5381 },
        });
        const obj = typeof d === "string" ? stripJsonp(d) : d;
        const lrc = (obj && obj.lyric) || "";
        if (!String(lrc).trim()) return null;
        const out = { rawLrc: lrc };
        if (obj.trans && String(obj.trans).trim()) out.translation = obj.trans;
        return out;
    },

    /* ------------------------------ 评论 ------------------------------ */

    async getMusicComments(musicItem, page = 1) {
        const id = idOf(musicItem);
        if (!/^\d+$/.test(id)) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const d = await http(`${HOST}/base/fcgi-bin/fcg_global_comment_h5.fcg`, {
            params: {
                g_tk: 5381,
                format: "json",
                cid: 205360772,
                reqtype: 2,
                biztype: 2,
                topid: id,
                cmd: 6,
                pagenum: p - 1,
                pagesize: PAGE,
            },
        });
        const obj = typeof d === "string" ? stripJsonp(d) : d;
        if (!obj || obj.code !== 0) throw err("评论接口返回异常", "PLUGIN_ERROR");
        const list = (obj.comment && obj.comment.commentlist) || [];
        return {
            isEnd: list.length < PAGE,
            data: list.map((c) => ({
                id: String(c.commentid || ""),
                nickName: c.nick || c.encrypt_uin || "",
                avatar: c.avatarurl || "",
                comment: c.rootcommentcontent || c.content || "",
                like: Number(c.praisenum || 0),
                createdAt: (Number(c.commenttime || 0) || 0) * 1000,
            })),
        };
    },

    /* ------------------------------ 榜单 ------------------------------ */

    async getTopLists() {
        const list = await cached("toplists", 60_000, async () => {
            const d = await http(`${HOST}/v8/fcg-bin/fcg_myqq_toplist.fcg`, {
                params: {
                    format: "json",
                    g_tk: 5381,
                    loginUin: 0,
                    hostUin: 0,
                    inCharset: "utf8",
                    outCharset: "utf-8",
                    notice: 0,
                    platform: "yqq",
                    needNewCode: 0,
                },
            });
            return (((d.data || {}).topList) || []).map((t) => ({
                id: `${PLATFORM}-rank:${t.id}`,
                platform: PLATFORM,
                rawId: String(t.id),
                title: t.topTitle || "",
                artwork: t.picUrl || "",
                description: t.updateFrequency || (t.listennum ? `播放 ${t.listennum}` : ""),
            }));
        });
        return [
            { title: "官方榜", data: list.filter((t) => OFFICIAL_RANK_RE.test(t.title)) },
            { title: "特色榜", data: list.filter((t) => !OFFICIAL_RANK_RE.test(t.title)) },
        ];
    },

    async getTopListDetail(rank, page = 1) {
        const id = idOf(rank);
        if (!/^\d+$/.test(id)) return { isEnd: true, musicList: [] };
        const p = Math.max(0, Math.max(1, Number(page) || 1) - 1);
        const rows = await cached(`rank:${id}:${p}`, 60_000, async () => {
            const d = await http(`${HOST}/v8/fcg-bin/fcg_v8_toplist_cp.fcg`, {
                params: {
                    topid: id,
                    format: "json",
                    num: 100,
                    page: p,
                    g_tk: 5381,
                    loginUin: 0,
                    hostUin: 0,
                    inCharset: "utf8",
                    outCharset: "utf-8",
                    notice: 0,
                    platform: "yqq",
                    needNewCode: 0,
                },
            });
            const obj = typeof d === "string" ? stripJsonp(d) : d;
            return (obj.songlist || []).map(songToItem);
        });
        return { isEnd: rows.length < 100, musicList: rows };
    },

    /* ------------------------------ 推荐歌单 ------------------------------ */

    async getRecommendPlaylistTags() {
        return {
            pinned: { id: "cat:10000000:5", title: "热门歌单" },
            data: [
                {
                    title: "推荐",
                    data: [
                        { id: "cat:10000000:5", title: "热门歌单" },
                        { id: "cat:10000000:2", title: "最新歌单" },
                    ],
                },
                {
                    title: "风格",
                    data: [
                        { id: "cat:76:5", title: "浪漫情歌" },
                        { id: "cat:167:5", title: "休闲格调" },
                        { id: "cat:201:5", title: "翻唱原创" },
                    ],
                },
            ],
        };
    },

    async getRecommendPlaylistsByTag(tag, page = 1) {
        const id = String((tag && tag.id) || "");
        const m = id.match(/^cat:(\d+):(\d+)$/);
        if (!m) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const size = 30;
        const d = await http(`${HOST}/splcloud/fcgi-bin/fcg_get_diss_by_tag.fcg`, {
            params: {
                platform: "yqq",
                hostUin: 0,
                sin: (p - 1) * size,
                ein: p * size - 1,
                sortId: m[2],
                needNewCode: 0,
                categoryId: m[1],
                rnd: Math.random(),
                format: "json",
                inCharset: "utf8",
                outCharset: "utf-8",
            },
        });
        const obj = d && d.code === 0 ? d : stripJsonp(d);
        const list = ((obj.data || {}).list) || [];
        return { isEnd: list.length < size, data: list.map(playlistToItem) };
    },

    /* ------------------------------ 歌单 / 专辑 ------------------------------ */

    async getPlaylistInfo(playlist, page = 1) {
        const id = idOf(playlist);
        if (!/^\d+$/.test(id)) return { isEnd: true, musicList: [] };
        const isAlbum = String((playlist && playlist.id) || "").indexOf(`${PLATFORM}-al:`) === 0;
        const p = Math.max(1, Number(page) || 1);
        if (isAlbum) {
            const pack = await cached(`al:${id}`, 60_000, () => albumTracks(id, 100));
            const { isEnd, data } = paginate(pack.songs, p);
            return { isEnd, musicList: data, albumItem: { title: pack.meta.title, artwork: pack.meta.artwork } };
        }
        const pack = await cached(`pl:${id}`, 60_000, () => playlistDiss(id));
        const { isEnd, data } = paginate(pack.songs, p);
        return { isEnd, musicList: data, playlistItem: pack.meta };
    },

    async getAlbumInfo(album, page = 1) {
        const id = idOf(album);
        if (!id) return { isEnd: true, musicList: [] };
        const p = Math.max(1, Number(page) || 1);
        const pack = await cached(`al:${id}`, 60_000, () => albumTracks(id, 100));
        const { isEnd, data } = paginate(pack.songs, p);
        return { isEnd, musicList: data, albumItem: { title: pack.meta.title, artwork: pack.meta.artwork } };
    },

    /* ------------------------------ 导入 ------------------------------ */

    async importMusicItem(urlLike) {
        const url = pickUrl(urlLike);
        if (!url) return null;
        if (/taoge\.html|\/playlist\/|disstid=/.test(url)) return null;
        if (!/qq\.com/.test(url)) return null;
        let songid = (url.match(/[?&#]songid=(\d+)/) || [])[1] || "";
        let songmid = (url.match(/[?&#]songmid=([0-9A-Za-z]+)/) || [])[1] || "";
        if (!songmid) songmid = (url.match(/songDetail\/([0-9A-Za-z]+)/) || [])[1] || "";
        if (!songid && !songmid && /__share=/.test(url)) {
            const res = await http(url, { text: true, timeout: 8000 });
            const html = typeof res === "string" ? res : JSON.stringify(res || "");
            songid = (html.match(/songid[='":\s]*(\d{4,})/) || [])[1] || "";
            songmid = (html.match(/songmid[='":\s]*([0-9A-Za-z]{10,})/) || [])[1] || "";
            if (!songmid) songmid = (html.match(/songDetail\/([0-9A-Za-z]+)/) || [])[1] || "";
        }
        if (!songid && !songmid) return null;
        return this.getMusicInfo({ rawId: songid, rawMid: songmid, id: `${PLATFORM}:${songid || 0}` });
    },

    async importPlaylist(urlLike) {
        const url = pickUrl(urlLike);
        if (!url || !/qq\.com/.test(url)) return null;
        if (!/taoge\.html|\/playlist\/|disstid=/.test(url)) return null;
        const disstid =
            (url.match(/[?&#]id=(\d{6,})/) || [])[1] ||
            (url.match(/playlist\/(\d{6,})/) || [])[1] ||
            (url.match(/disstid=(\d{6,})/) || [])[1];
        if (!disstid) return null;
        const pack = await playlistDiss(disstid);
        return pack.songs;
    },

    async importMusicSheet(urlLike) {
        return this.importPlaylist(urlLike);
    },
};
