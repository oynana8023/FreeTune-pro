/* global env, module */
/**
 * 聚合增强包 · FreeTune 扩展插件
 *
 * 只做「空壳 App 装不了、但上游公开接口稳定」的增强能力，绝不提供播放地址：
 *  - 评论区：QQ 音乐公开评论接口（匿名可用），按歌名+歌手反查 QQ songmid
 *  - 歌手写真：网易云 1v1 写真 / 头像 / 专辑封面墙
 *  - 新碟速递：网易云官方新专辑
 */
const axios = require("axios");

const UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const QQ_HEADERS = { "User-Agent": UA, Referer: "https://y.qq.com/" };
const NE_HEADERS = {
    "User-Agent": UA,
    Referer: "https://music.163.com/",
    Cookie: "appver=2.9.7; os=pc;",
};

const TTL = 30 * 60 * 1000;
const cache = new Map();

const text = v => (v === undefined || v === null ? "" : String(v).trim());
const norm = s => text(s).replace(/\s+/g, "").toLowerCase();

function cached(key, ttl, producer) {
    const hit = cache.get(key);
    const now = Date.now();
    if (hit && now - hit.at < ttl) return hit.value;
    const value = producer();
    cache.set(key, { at: now, value });
    value.catch(() => cache.delete(key));
    return value;
}

/** 强制文本 + 手动 JSON 解析：QQ 部分接口 content-type 是 text/html，axios 直接解析会炸 */
async function getJson(url, config) {
    const res = await axios.get(url, {
        timeout: 5000,
        ...config,
        headers: { "User-Agent": UA, ...((config && config.headers) || {}) },
        responseType: "text",
        transformResponse: [x => x],
    });
    let raw = typeof res.data === "string" ? res.data : JSON.stringify(res.data);
    raw = raw.trim();
    // 兼容 jsonp / callback(...)
    const brace = raw.indexOf("{");
    if (brace > 0) raw = raw.slice(brace);
    if (raw.endsWith(")") || raw.endsWith(";")) raw = raw.replace(/\)\s*;?\s*$/, "");
    return JSON.parse(raw);
}

/* ---------------------------- QQ 评论 ---------------------------- */

async function searchQQSong(keyword) {
    return cached("QQS:" + keyword, TTL, async () => {
        const payload = JSON.stringify({
            comm: { ct: 24, cv: 10000, g_tk: 5381, format: "json" },
            req_1: {
                method: "DoSearchForQQMusicDesktop",
                module: "music.search.SearchCgiService",
                param: { num_per_page: 10, page_num: 1, query: keyword, search_type: 0 },
            },
        });
        const res = await getJson("https://u.y.qq.com/cgi-bin/musicu.fcg", {
            headers: QQ_HEADERS,
            params: { data: payload },
        });
        const list = (((res || {}).req_1 || {}).data || {}).body || {};
        return ((list.song || {}).list || []).map(song => ({
            mid: text(song.songmid || song.mid),
            title: text(song.songname || song.name || song.title),
            artist: (song.singer || []).map(s => s.name).filter(Boolean).join("、"),
        }));
    });
}

/** 用歌名+歌手在 QQ 找一个最像的 songmid（评论接口只认 songmid） */
async function resolveQQMid(musicItem) {
    const title = text(musicItem && musicItem.title);
    if (!title) return "";
    const artist = text(musicItem && musicItem.artist).split(/[、,，/&]/)[0];
    const key = (title + " " + artist).trim();
    return cached("QQMID:" + key, 6 * 60 * 60 * 1000, async () => {
        const rows = await searchQQSong(key);
        const t = norm(title);
        const a = norm(artist);
        let best = "";
        let bestScore = -1;
        rows.forEach(row => {
            const rt = norm(row.title);
            const ra = norm(row.artist);
            let score = 0;
            if (rt === t) score += 10;
            else if (rt.indexOf(t) >= 0 || t.indexOf(rt) >= 0) score += 5;
            else return;
            if (a && ra.indexOf(a) >= 0) score += 4;
            if (score > bestScore) {
                bestScore = score;
                best = row.mid;
            }
        });
        return bestScore >= 5 ? best : "";
    });
}

function formatQQComment(raw) {
    if (!raw) return null;
    return {
        id: String(raw.commentid || raw.commentId || ""),
        nickName: text(raw.nick) || "QQ音乐用户",
        avatar: text(raw.avatarurl),
        comment: text(raw.rootcommentcontent || raw.content),
        like: Number(raw.praisenum || 0),
        createdAt: raw.time ? Number(raw.time) * 1000 : 0,
    };
}

async function getMusicComments(musicItem, page) {
    const currentPage = Math.max(1, Number(page) || 1);
    const mid = text(musicItem && (musicItem.qqMid || musicItem.songmid)) || (await resolveQQMid(musicItem));
    if (!mid) {
        throw new Error("QQ 侧没找到对应歌曲，无法取评论");
    }
    const res = await getJson("https://c.y.qq.com/base/fcgi-bin/fcg_global_comment_h5.fcg", {
        headers: QQ_HEADERS,
        params: {
            g_tk: 5381,
            loginUin: 0,
            hostUin: 0,
            format: "json",
            inCharset: "utf8",
            outCharset: "utf-8",
            notice: 0,
            platform: "yqq.json",
            needNewCode: 0,
            cid: 205360772,
            reqtype: 2,
            biztype: 1,
            topid: mid,
            cmd: 8,
            needmusiccrit: 0,
            pagenum: currentPage - 1,
            pagesize: 25,
        },
    });
    const list = [];
    if (currentPage === 1) {
        (((res || {}).hot_comment || {}).commentlist || []).forEach(c => list.push(c));
    }
    (((res || {}).comment || {}).commentlist || []).forEach(c => list.push(c));
    const seen = new Set();
    const comments = list
        .map(formatQQComment)
        .filter(c => {
            if (!c || !c.id || seen.has(c.id)) return false;
            seen.add(c.id);
            return !!c.comment;
        });
    const total = Number((((res || {}).comment || {}).commenttotal) || 0);
    if (!comments.length && currentPage === 1 && !list.length) {
        throw new Error("QQ 评论列表为空（接口可能限流）");
    }
    return { isEnd: currentPage * 25 >= total || !list.length, data: comments };
}

/* ---------------------------- 歌手写真 ---------------------------- */

function enlarge(url, size) {
    if (!url) return "";
    let u = String(url).replace(/^http:/, "https:");
    if (u.indexOf("music.126.net") >= 0) {
        u += (u.indexOf("?") >= 0 ? "&" : "?") + "param=" + size + "y" + size;
    }
    return u;
}

async function searchNeteaseArtist(name) {
    return cached("NEA:" + name, TTL, async () => {
        const res = await getJson("https://music.163.com/api/search/get", {
            headers: NE_HEADERS,
            params: { s: name, type: 100, limit: 5, offset: 0 },
        });
        const artists = (((res || {}).result || {}).artists || []);
        let best = null;
        artists.forEach(a => {
            if (!best && a && a.id) best = a;
        });
        return best;
    });
}

async function getArtistImages(artistItem, page) {
    const currentPage = Math.max(1, Number(page) || 1);
    const name = text((artistItem && (artistItem.name || artistItem.title)) || "");
    const source = (artistItem && artistItem.source) || "";
    const rawId = text((artistItem && (artistItem.rawId || artistItem.id)) || "");
    const list = [];
    const seen = new Set();
    const push = img => {
        if (!img || !img.url || seen.has(img.url)) return;
        seen.add(img.url);
        list.push(img);
    };

    let neArtist = null;
    if (source === "netease" && /^\d+$/.test(rawId)) {
        try {
            const res = await getJson("https://music.163.com/api/artist/" + rawId, { headers: NE_HEADERS });
            neArtist = (res || {}).artist || null;
        } catch (e) {
            neArtist = null;
        }
    }
    if (!neArtist && name) {
        try {
            neArtist = await searchNeteaseArtist(name);
        } catch (e) {
            neArtist = null;
        }
    }

    if (neArtist) {
        const photo = enlarge(neArtist.img1v1Url || neArtist.picUrl, 1200);
        const avatar = enlarge(neArtist.picUrl, 1000);
        if (photo) push({ id: rawId + ":photo", url: photo, thumbUrl: photo, kind: "photo", title: (name || "") + " 写真" });
        if (avatar) push({ id: rawId + ":avatar", url: avatar, thumbUrl: avatar, kind: "avatar", title: (name || "") + " 头像" });
        try {
            const res = await getJson("https://music.163.com/api/artist/albums/" + neArtist.id, {
                headers: NE_HEADERS,
                params: { limit: 30, offset: (currentPage - 1) * 30 },
            });
            const albums = (res || {}).hotAlbums || [];
            albums.forEach(album => {
                const cover = enlarge(album.picUrl || album.coverImgUrl, 1000);
                if (cover) {
                    push({ id: String(album.id), url: cover, thumbUrl: cover, kind: "album", title: text(album.name) });
                }
            });
            return { isEnd: albums.length < 30, data: list };
        } catch (e) {
            return { isEnd: true, data: list };
        }
    }

    const fallback = (artistItem && (artistItem.avatar || artistItem.artwork)) || "";
    if (fallback) push({ id: rawId + ":avatar", url: fallback, thumbUrl: fallback, kind: "avatar", title: name });
    return { isEnd: true, data: list };
}

/* ---------------------------- 新碟速递 ---------------------------- */

function newAlbumSheet() {
    return { id: "aggregator:newalbum", source: "aggregator", name: "newalbum", title: "新碟速递" };
}

async function getTopLists() {
    return [{ title: "新碟速递", data: [newAlbumSheet()] }];
}

async function getTopListDetail(topListItem, page) {
    const currentPage = Math.max(1, Number(page) || 1);
    const res = await getJson("https://music.163.com/api/album/new", {
        headers: NE_HEADERS,
        params: { area: "ALL", offset: (currentPage - 1) * 30, limit: 30 },
    });
    const albums = ((res || {}).albums || []).map(album => {
        const artist = (album.artists || [])[0] || album.artist || {};
        return {
            id: "netease_album:" + album.id,
            platform: "netease",
            source: "netease",
            rawId: String(album.id),
            title: text(album.name),
            artist: text(artist.name) || "网易云音乐",
            artwork: enlarge(album.picUrl, 400),
            description: album.publishTime
                ? "新碟速递 · " + new Date(Number(album.publishTime)).toLocaleDateString("zh-CN")
                : "新碟速递",
            worksNum: Number(album.size || 0),
        };
    });
    return { isEnd: albums.length < 30, data: albums };
}

module.exports = {
    platform: "aggregator",
    version: "1.0.0",
    author: "FreeTune",
    description: "聚合增强包：QQ 评论 / 歌手写真 / 新碟速递（不含播放源）",
    supportedSearchType: [],
    getMusicComments,
    getArtistImages,
    getTopLists,
    getTopListDetail,
    getMusicSheetInfo: getTopListDetail,
};
