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

/**
 * 同一接口的多个可用域名。
 * QQ 的搜索域历史上在 shc / c.y 之间搬过家，实测两边都可能 200 也可能 500；
 * 单点写死就会出现「昨天还能搜，今天全空」。这里按顺序试，全挂才报错。
 */
async function httpAny(urls, opts = {}) {
    let last = null;
    for (const url of urls) {
        try {
            return await http(url, opts);
        } catch (e) {
            last = e;
            // 404 / 429 是「明确答复」，换域名没有意义，直接抛
            if (e && (e.code === "NOT_FOUND" || e.code === "RATE_LIMITED")) throw e;
        }
    }
    throw last || err("接口无响应", "NETWORK_ERROR");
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

/**
 * musicu GET 形式：部分模块（歌手歌曲 musichall.song_list_server）在 POST 链路上
 * 受上游 reset 影响，GET `data=` JSON 实测可用；复用 comm/ua/cookie 口径。
 */
async function musicuGet(payload) {
    const body = Object.assign(
        { comm: { ct: 24, cv: 4747474, platform: "y.qq.json", uin: loginUin() } },
        payload,
    );
    const headers = { "User-Agent": UA, Referer: "https://y.qq.com/" };
    const ck = userCookie();
    if (ck) headers.Cookie = ck;
    let res;
    try {
        res = await axios({
            url: MU,
            method: "GET",
            params: { data: JSON.stringify(body) },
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

/** 歌手封面走 T001（T002 为专辑封面，对歌手 mid 返 404） */
function singerCover(mid) {
    return mid ? `https://y.gtimg.cn/music/photo_new/T001R300x300M002${mid}.jpg` : "";
}

function qqArtistToItem(s) {
    const src = s || {};
    const mid = src.Fsinger_mid || "";
    const sid = String(src.Fsinger_id || mid);
    return {
        id: `${PLATFORM}-artist:${sid}`,
        platform: PLATFORM,
        rawId: sid,
        rawMid: mid,
        name: src.Fsinger_name || "",
        avatar: singerCover(mid),
        worksNum: 0,
        description: src.Fother_name || "",
        // 兼容旧调用反查（详情走 getArtistWorks / getArtistImages）
        title: src.Fsinger_name || "",
        artist: src.Fsinger_name || "",
        artwork: singerCover(mid),
    };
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
    const payType = (pay.payplay || pay.pay_play || pay.payplay_media) ? 1 : 0;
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
    const songCount =
        src.songnum ||
        src.song_num ||
        src.total_num ||
        src.song_count ||
        (src.latest_song && (src.latest_song.song_count || src.latest_song.songnum)) ||
        0;
    const singers = src.singers || src.singer_list || [];
    return {
        id: `${PLATFORM}-al:${albummid || albumid}`,
        platform: PLATFORM,
        rawId: String(albummid || albumid),
        title: src.albumName || src.albumname || src.album_name || "",
        artist:
            src.singerName ||
            src.singername ||
            (Array.isArray(singers) ? singers.map((x) => x.name || x.singer_name).join("、") : ""),
        artwork: albumCover(albummid),
        worksNum: songCount,
        description: String(src.publicTime || src.public_time || src.pubTime || src.pub_time || src.pubtime || src.publish_time || "").slice(0, 10),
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
    /*
     * 老接口的专辑信息以前在 root.album，实测 2026-12 已搬到 root.getAlbumInfo
     * （字段名带 F 前缀：Falbum_name / Falbum_mid）。两种都读，缺哪个都不至于空标题。
     */
    const album = root.album || {};
    const flat = root.getAlbumInfo || {};
    return {
        meta: {
            id: `${PLATFORM}-al:${albummid}`,
            title: album.name || album.albumName || flat.Falbum_name || "",
            artwork: albumCover(albummid),
            worksNum: rows.length,
            description: String(album.desc || flat.Falbum_desc || "").slice(0, 200),
            artist: (album.singer_list || []).map((x) => x.name).join("、"),
        },
        songs: rows.map(songToItem),
    };
}

module.exports = {
    platform: PLATFORM,
    version: "1.1.3",
    name: "QQ音乐音源（夏风分包）",
    author: "夏风Pro",
    description:
        "QQ音乐：搜索（歌曲/专辑/歌单）/Cookie 登录取会员链/歌词/评论/官方榜与特色榜/歌单分类/专辑/链接导入",
    defaultSearchType: "music",
    supportedSearchType: ["music", "album", "lyric"],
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
        // 三种凭据任一条存在就算登录过：qm_keystream（网页登录）、uin/p_uin（QQ 号）、wxuin（微信登录）
        const hasLogin = !!(jar.qm_keystream || jar.uin || jar.p_uin || jar.wxuin);
        if (!hasLogin) return { loggedIn: false };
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
        if (type === "lyric") return await this.searchLyric(kw, p);
        if (type !== "music") return { isEnd: true, data: [] };
        // 搜索主备：shc（现用） → c.y client_search_cp（老域，实测仍可用）。
        // 两边都返回空才算「真的搜不到」，单边空不判死。
        const d = await httpAny(
            [
                `${SEARCH_HOST}/soso/fcgi-bin/search_for_qq_cp`,
                `${HOST}/soso/fcgi-bin/client_search_cp`,
            ],
            { params: common },
        );
        const songs = (((d.data || {}).song) || {}).list || [];
        // 搜不到就是搜不到：返回空列表（isEnd=true），不报错——报错会让用户以为接口坏了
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
        // 用户常常把「单曲分享」粘进「导入歌单」，这里兜一层：单曲也当一条歌单收下
        const pack = await this.importPlaylist(urlLike);
        if (pack && pack.length) return pack;
        const one = await this.importMusicItem(urlLike);
        return one ? [one] : null;
    },

    /* ------------------------------ 歌词搜索 ------------------------------ */

    /**
     * 按关键词搜歌词候选。
     * QQ 没有独立的歌词检索接口，但 soso 的 t=7 会返回「带歌词的歌」列表
     * （字段：songmid / songname / singer / albumname），选中之后再取词即可。
     */
    async searchLyric(keyword, page = 1) {
        const kw = String(keyword || "").trim();
        if (!kw) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const d = await httpAny(
            [
                `${SEARCH_HOST}/soso/fcgi-bin/search_for_qq_cp`,
                `${HOST}/soso/fcgi-bin/client_search_cp`,
            ],
            { params: { w: kw, format: "json", p, n: PAGE, cr: 1, platform: "yqq", t: 7 } },
        );
        const rows = (((d.data || {}).lyric) || {}).list || [];
        return {
            isEnd: rows.length < PAGE,
            data: rows.map((row) => {
                const singers = Array.isArray(row.singer) ? row.singer : [];
                return {
                    id: `${PLATFORM}-lr:${row.songmid}`,
                    platform: PLATFORM,
                    rawId: String(row.songmid || ""),
                    rawMid: String(row.songmid || ""),
                    title: row.songname || "",
                    artist: singers.map((x) => x.name).filter(Boolean).join("、"),
                    album: row.albumname || "",
                    duration: Math.round(Number(row.interval) || 0),
                };
            }),
        };
    },

    /** 选中候选后取词：候选只带 songmid，不认识就按歌名+歌手搜一次 */
    async getLyricById(candidate) {
        const mid = String((candidate && (candidate.rawMid || candidate.rawId)) || "").trim();
        if (mid) {
            const d = await http(`${HOST}/lyric/fcgi-bin/fcg_query_lyric_new.fcg`, {
                params: { songmid: mid, format: "json", nobase64: 1, g_tk: 5381 },
            });
            const obj = typeof d === "string" ? stripJsonp(d) : d;
            const lrc = (obj && obj.lyric) || "";
            if (String(lrc).trim()) {
                return obj.trans && String(obj.trans).trim()
                    ? { rawLrc: lrc, translation: obj.trans }
                    : { rawLrc: lrc };
            }
        }
        return this.getLyric(candidate);
    },

    /* ------------------------------ 导出 ------------------------------ */

    /**
     * 导出播放列表。
     * 注意：插件只能拿到「歌名/歌手/平台 id」，拿不到可直接播放的直链
     * （直链有时效、且要登录态），所以 m3u 里不写 URL 行，只写 EXTINF 元信息；
     * 需要「能直接放」的清单请用 txt/json，交给别的工具去解析。
     */
    /** 歌手墙：全站歌手列表（v8.fcg channel=singer）。地区/性别/团体编码一期未下发，留空 */
    async getArtistList(page = 1, options) {
        const p = Math.max(1, Number(page) || 1);
        const pagesize = 30;
        const d = await http(`${HOST}/v8/fcg-bin/v8.fcg`, {
            params: {
                channel: "singer",
                page: "list",
                key: "all_all_all",
                pagesize,
                pagenum: p,
                format: "json",
                platform: "yqq",
                g_tk: 5381,
            },
        });
        const list = ((d.data || {}).list) || [];
        return { isEnd: list.length < pagesize, data: list.map(qqArtistToItem) };
    },

    /**
     * 歌手作品：
     *  - album：歌手专辑 fcg（`fcg_v8_singer_album.fcg?singermid=`）；
     *  - music：musicu 歌手歌曲（`musichall.song_list_server` / `GetSingerSongList`，GET 链）。
     * 缺 singerMid（rawMid）时返回空，由详情页回退搜索反查。
     */
    async getArtistWorks(artist, page = 1, type = "music") {
        const mid = midOf(artist);
        if (!mid) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const size = 30;

        if (type === "album") {
            const d = await http(`${HOST}/v8/fcg-bin/fcg_v8_singer_album.fcg`, {
                params: {
                    singermid: mid,
                    page: p,
                    num: size,
                    format: "json",
                    platform: "yqq",
                    g_tk: 5381,
                },
            });
            const list = ((d.data || {}).list) || [];
            const total = Number((d.data || {}).total || list.length);
            return { isEnd: p * size >= total, data: list.map(albumToItem) };
        }

        if (type !== "music") return { isEnd: true, data: [] };
        const begin = (p - 1) * size;
        const d = await musicuGet({
            singerSongList: {
                module: "musichall.song_list_server",
                method: "GetSingerSongList",
                param: { order: 1, singerMid: mid, begin, num: size },
            },
        });
        const root = (d.singerSongList && d.singerSongList.data) || {};
        const songList = root.songList || [];
        const songs = songList.map((it) => (it && it.songInfo) || it).map(songToItem);
        const total = Number(root.totalNum || songs.length);
        return { isEnd: begin + size >= total, data: songs };
    },

    /**
     * 歌手写真：QQ 写真接口当前受风控（500003，需登录态），沙箱不可用；
     * 暂返回歌手头像单张兜底，相册待真机抓包后补。
     */
    async getArtistImages(artist) {
        const mid = midOf(artist);
        const id = idOf(artist);
        const url = mid ? singerCover(mid) : "";
        if (!url) return { data: [] };
        const name = (artist && (artist.name || artist.title || artist.artist)) || "";
        return {
            data: [
                { id: `${id}-avatar`, url, thumbUrl: url, kind: "avatar", title: name },
            ],
        };
    },

    /**
     * 新碟速递：musicu 专辑馆 `music.web_album_library` / `get_album_by_tags`，
     * area=1（内地），sort=2 最新；sin 偏移、num 页长。其余地区待真机按需扩。
     */
    async getNewAlbums(page = 1) {
        const p = Math.max(1, Number(page) || 1);
        const size = 30;
        const sin = (p - 1) * size;
        const d = await musicuGet({
            albumlib: {
                module: "music.web_album_library",
                method: "get_album_by_tags",
                param: {
                    area: 1,
                    company: -1,
                    genre: -1,
                    type: -1,
                    year: -1,
                    sort: 2,
                    get_tags: 0,
                    sin,
                    num: size,
                    click_albumid: 0,
                },
            },
        });
        const list = ((((d.albumlib || {}).data) || {}).list) || [];
        return { isEnd: list.length < size, data: list.map(albumToItem) };
    },

    async exportPlaylist(list, format = "txt") {
        const items = Array.isArray(list) ? list : [];
        const fmt = String(format || "txt").toLowerCase();
        const name = `QQ音乐歌单-${new Date().toISOString().slice(0, 10)}`;
        if (!items.length) return { name, format: fmt, content: "" };
        if (fmt === "json") {
            return {
                name,
                format: "json",
                mime: "application/json",
                content: JSON.stringify(
                    items.map((it) => ({
                        platform: it.platform || PLATFORM,
                        id: it.id,
                        title: it.title || "",
                        artist: it.artist || "",
                        album: it.album || "",
                        duration: Number(it.duration) || 0,
                    })),
                    null,
                    2,
                ),
            };
        }
        if (fmt === "m3u") {
            const lines = ["#EXTM3U"];
            items.forEach((it) => {
                const sec = Math.max(0, Math.round(Number(it.duration) || 0));
                lines.push(`#EXTINF:${sec},${it.title || ""} - ${it.artist || ""}`);
                lines.push(`# 无直链：${it.platform || PLATFORM} / ${it.id || ""}`);
            });
            return { name, format: "m3u", mime: "audio/x-mpegurl", content: lines.join("\n") };
        }
        const text = items
            .map((it) => `${it.title || ""}${it.artist ? ` - ${it.artist}` : ""}`)
            .join("\n");
        return { name, format: "txt", mime: "text/plain", content: text };
    },
};
