/* global env, require, module */
/**
 * 网易云音乐 · FreeTune 全能力音源插件
 *
 * 定位：第三方音源插件，安装后由插件提供能力，卸载即彻底消失，主程序不内置任何音源。
 * 能力：搜索（歌曲/专辑/歌手/歌单）、排行榜、歌单、专辑、歌词、评论、播放地址。
 * 说明：播放走网易公开的外链地址（免费曲目可用，VIP 曲目受版权限制会失败，属网易侧限制）。
 * MV 需要 weapi 加密，暂未开放；本插件 supportedSearchType 不含 mv。
 */
const axios = require("axios");

const PLATFORM = "netease";
const UA =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const BASE = "https://music.163.com";

function http(path, { method = "GET", params, data, cookie } = {}) {
    return axios({
        url: `${BASE}${path}`,
        method,
        params,
        data,
        timeout: 15000,
        headers: {
            "User-Agent": UA,
            Referer: `${BASE}/`,
            Cookie: cookie || "os=pc; appver=2.9.7",
            ...(method === "POST"
                ? { "Content-Type": "application/x-www-form-urlencoded" }
                : {}),
        },
        validateStatus: () => true,
    }).then(res => res.data);
}

/** 简单 TTL 缓存：列表/详情/评论重复打开时不再重复打网络 */
const CACHE = new Map();
const CACHE_MAX = 200;
function cached(key, ttl, loader) {
    const now = Date.now();
    const hit = CACHE.get(key);
    if (hit && hit.expire > now) {
        return Promise.resolve(hit.value);
    }
    return Promise.resolve(loader()).then(value => {
        if (CACHE.size >= CACHE_MAX) {
            const first = CACHE.keys().next().value;
            if (first !== undefined) CACHE.delete(first);
        }
        CACHE.set(key, { value, expire: now + ttl });
        return value;
    });
}

const cookieOf = () => {
    try {
        const raw = env.userVariables && env.userVariables.cookie;
        return typeof raw === "string" ? raw : "";
    } catch (e) {
        return "";
    }
};

const pic = url => (url ? String(url).replace(/^http:/, "https:") : "");

function toMusic(song) {
    const artists = (song.ar || song.artists || []).map(a => a.name).join("、");
    const album = song.al || song.album || {};
    return {
        id: `${PLATFORM}:${song.id}`,
        source: PLATFORM,
        title: song.name || "未知歌曲",
        artist: artists,
        album: album.name || "",
        artwork: pic(album.picUrl || song.picUrl),
        duration: song.dt || song.duration || 0,
        rawId: String(song.id),
        albumId: album.id || 0,
    };
}

function toSheet(playlist) {
    return {
        id: `${PLATFORM}-sheet:${playlist.id}`,
        source: PLATFORM,
        title: playlist.name || "网易云歌单",
        artist: (playlist.creator && playlist.creator.nickname) || "网易云音乐",
        artwork: pic(playlist.coverImgUrl || playlist.picUrl),
        worksNum: playlist.trackCount || 0,
        rawId: String(playlist.id),
    };
}

async function searchSong(keyword, page, pagesize) {
    return cached(`search:song:${keyword}:${page}:${pagesize}`, 60_000, async () => {
    const data = await http("/api/search/get/web", {
        method: "POST",
        params: {
            s: keyword,
            type: 1,
            offset: (page - 1) * pagesize,
            limit: pagesize,
            total: true,
            csrf_token: "",
        },
        data: `s=${encodeURIComponent(keyword)}&type=1&offset=${
            (page - 1) * pagesize
        }&limit=${pagesize}&total=true`,
    });
    const songs = (data.result && data.result.songs) || [];
    return { isEnd: songs.length < pagesize, data: songs.map(toMusic) };
    });
}

async function searchSheet(keyword, page, pagesize) {
    return cached(`search:sheet:${keyword}:${page}:${pagesize}`, 60_000, async () => {
    const data = await http("/api/search/get/web", {
        method: "POST",
        params: {
            s: keyword,
            type: 1000,
            offset: (page - 1) * pagesize,
            limit: pagesize,
            total: true,
        },
    });
    const list =
        (data.result && (data.result.playlists || data.result.playList)) || [];
    return { isEnd: list.length < pagesize, data: list.map(toSheet) };
    });
}

async function searchAlbum(keyword, page, pagesize) {
    const data = await http("/api/search/get/web", {
        method: "POST",
        params: {
            s: keyword,
            type: 10,
            offset: (page - 1) * pagesize,
            limit: pagesize,
            total: true,
        },
    });
    const list = (data.result && data.result.albums) || [];
    return {
        isEnd: list.length < pagesize,
        data: list.map(item => ({
            id: `${PLATFORM}-album:${item.id}`,
            source: PLATFORM,
            title: item.name,
            artist: (item.artist && item.artist.name) || "",
            artwork: pic(item.picUrl),
            worksNum: item.size || 0,
            rawId: String(item.id),
        })),
    };
}

async function searchArtist(keyword, page, pagesize) {
    const data = await http("/api/search/get/web", {
        method: "POST",
        params: {
            s: keyword,
            type: 100,
            offset: (page - 1) * pagesize,
            limit: pagesize,
            total: true,
        },
    });
    const list = (data.result && data.result.artists) || [];
    return {
        isEnd: list.length < pagesize,
        data: list.map(item => ({
            id: `${PLATFORM}-artist:${item.id}`,
            source: PLATFORM,
            title: item.name,
            artist: (item.alias || []).join(" / "),
            artwork: pic(item.picUrl || item.img1v1Url),
            rawId: String(item.id),
        })),
    };
}

async function getMediaSource(musicItem) {
    const id = musicItem.rawId || String(musicItem.id).replace(`${PLATFORM}:`, "");
    const outer = `${BASE}/song/media/outer/url?id=${encodeURIComponent(id)}.mp3`;
    try {
        // HEAD 只解析 302 跳转，不下载音频；GET 会拉整首歌，导致点播放要等很久
        const res = await axios.request({
            url: outer,
            method: "HEAD",
            headers: { "User-Agent": UA, Referer: `${BASE}/` },
            maxRedirects: 5,
            timeout: 6000,
            validateStatus: () => true,
        });
        const finalUrl =
            (res.request && res.request.res && res.request.res.responseUrl) ||
            res.config.url;
        if (finalUrl && !/\/404$/.test(finalUrl)) {
            return {
                url: finalUrl,
                headers: { "User-Agent": UA, Referer: `${BASE}/` },
                quality: "standard",
            };
        }
    } catch (error) {
        // 预解析失败就直接把外链交给播放器，让播放器自己跟随跳转
    }
    return {
        url: outer,
        headers: { "User-Agent": UA, Referer: `${BASE}/` },
        quality: "standard",
    };
}

async function getMusicInfo(musicItem) {
    const raw = musicItem.rawId || String(musicItem.id).split(":")[1];
    const data = await http(`/api/song/detail?ids=[${raw}]`);
    const song = data.songs && data.songs[0];
    if (!song) {
        return musicItem;
    }
    const mapped = toMusic({
        id: song.id,
        name: song.name,
        ar: song.ar,
        al: song.al,
        dt: song.dt,
    });
    // 带出 MV id：引擎靠它直接构造 MV 条目，避免走容易被风控的 MV 搜索
    return { ...musicItem, ...mapped, mvid: Number(song.mv || 0) || undefined };
}

async function getLyric(musicItem) {
    const raw = musicItem.rawId || String(musicItem.id).split(":")[1];
    const data = await cached(`lyric:${raw}`, 30 * 60_000, () =>
        http(`/api/song/lyric?id=${raw}&lv=-1&kv=-1&tv=-1`),
    );
    return {
        rawLrc: (data.lrc && data.lrc.lyric) || "",
        translation:
            (data.tlyric && data.tlyric.lyric) ||
            (data.klyric && data.klyric.lyric) ||
            undefined,
    };
}

async function getTopLists() {
    const data = await cached("toplist", 5 * 60_000, () => http("/api/toplist/detail"));
    const groups = [
        {
            title: "网易云排行榜",
            data: (data.list || []).map(item => ({
                id: `${PLATFORM}-top:${item.id}`,
                source: PLATFORM,
                title: item.name,
                artwork: pic(item.coverImgUrl),
                description: item.updateFrequency || "",
                rawId: String(item.id),
            })),
        },
    ];
    return groups;
}

async function getPlaylistInfo(playlist, page) {
    const raw =
        playlist.rawId || String(playlist.id).split(":").pop();
    const data = await cached(`sheet:${raw}`, 5 * 60_000, () =>
        http(`/api/v6/playlist/detail?id=${raw}&n=1000`),
    );
    const detail = data.playlist || {};
    const all = (detail.tracks || []).map(toMusic);
    const pagesize = 100;
    const list = all.slice((page - 1) * pagesize, page * pagesize);
    return {
        isEnd: page * pagesize >= all.length,
        musicList: list,
        playlistItem: toSheet({
            id: detail.id,
            name: detail.name,
            coverImgUrl: detail.coverImgUrl,
            creator: detail.creator,
            trackCount: detail.trackCount,
        }),
    };
}

async function getTopListDetail(topListItem, page) {
    return getPlaylistInfo(
        { rawId: topListItem.rawId, id: topListItem.id, title: topListItem.title },
        page,
    );
}

async function getAlbumInfo(albumItem, page) {
    const raw = albumItem.rawId || String(albumItem.id).split(":").pop();
    const data = await cached(`album:${raw}`, 10 * 60_000, () => http(`/api/album/${raw}`));
    const album = data.album || {};
    const songs = (data.songs || []).map(toMusic);
    return {
        isEnd: true,
        musicList: songs,
        albumItem: {
            id: `${PLATFORM}-album:${raw}`,
            source: PLATFORM,
            title: album.name || albumItem.title,
            artist: (album.artist && album.artist.name) || "",
            artwork: pic(album.picUrl),
            worksNum: songs.length,
        },
    };
}

async function getMusicComments(musicItem, page = 1) {
    const raw = musicItem.rawId || String(musicItem.id).split(":")[1];
    const limit = 20;
    const offset = (page - 1) * limit;
    const data = await cached(`cmt:${raw}:${page}`, 60_000, () =>
        http(`/api/v1/resource/comments/R_SO_4_${raw}?limit=${limit}&offset=${offset}`),
    );
    const list = data.comments || data.hotComments || [];
    return {
        isEnd: list.length < limit,
        data: list.map(item => ({
            id: String(item.commentId || ""),
            nickName: (item.user && item.user.nickname) || "网易云用户",
            avatar: pic(item.user && item.user.avatarUrl),
            comment: item.content || "",
            like: Number(item.likedCount || 0),
            createdAt: Number(item.time || 0),
        })).filter(item => item.comment),
    };
}


/* ------------------------------ MV ------------------------------ */

function toMv(raw, musicItem) {
    if (!raw || !raw.id) return null;
    return {
        id: `netease_mv:${raw.id}`,
        source: "netease_mv",
        rawId: String(raw.id),
        mvid: Number(raw.id),
        title: raw.name || (musicItem && musicItem.title) || "",
        artist:
            raw.artistName ||
            (raw.artists && raw.artists[0] && raw.artists[0].name) ||
            (musicItem && musicItem.artist) ||
            "",
        artwork: String(raw.cover || (musicItem && musicItem.artwork) || "").replace(
            /^http:/,
            "https:",
        ),
        duration: Number(raw.duration || 0),
        playCount: Number(raw.playCount || 0),
        publishTime: raw.publishTime || "",
        desc: raw.desc || raw.briefDesc || "",
    };
}

function mvMatches(mv, musicItem) {
    const norm = v =>
        String(v || "")
            .replace(/[\s\u3000]/g, "")
            .replace(/[（(【][^)）】]*[)）】]/g, "")
            .toLowerCase();
    const t = norm(musicItem && musicItem.title);
    const mt = norm(mv.title);
    if (!t || !mt) return false;
    if (!(mt === t || mt.includes(t) || t.includes(mt))) return false;
    const a = norm(String((musicItem && musicItem.artist) || "").split(/[、,，/]/)[0]);
    const ma = norm(mv.artist);
    return a && ma ? ma.includes(a) || a.includes(ma) : mt === t;
}

async function getMusicMVs(musicItem, page = 1) {
    if (!musicItem) return { isEnd: true, data: [] };
    const mvid = Number(musicItem.mvid || 0);
    if (mvid > 0) {
        try {
            const data = await cached(`mvd:${mvid}`, 6 * 3600_000, () =>
                http(`/api/mv/detail?id=${mvid}&idType=mv`),
            );
            const item = toMv(data.data, musicItem);
            return { isEnd: true, data: item ? [item] : [] };
        } catch {
            return { isEnd: true, data: [] };
        }
    }
    const title = String(musicItem.title || "").trim();
    if (!title) return { isEnd: true, data: [] };
    const artist = String(musicItem.artist || "").split(/[、,，/]/)[0];
    const keyword = `${title} ${artist}`.trim();
    const limit = 20;
    try {
        const data = await cached(`mvs:${keyword}:${page}`, 30 * 60_000, () =>
            http(
                `/api/search/get?s=${encodeURIComponent(keyword)}&type=1004&limit=${limit}&offset=${
                    (page - 1) * limit
                }`,
            ),
        );
        const mvs = ((data.result && data.result.mvs) || [])
            .map(raw => toMv(raw, musicItem))
            .filter(Boolean)
            .filter(mv => mvMatches(mv, musicItem));
        return { isEnd: true, data: mvs.slice(0, 8) };
    } catch {
        return { isEnd: true, data: [] };
    }
}

/** MV 直链带 wsTime 签名，约 2 秒失效：绝不缓存，点播时现取 */
async function getVideoUrl(videoItem) {
    const raw = (videoItem && videoItem.raw) || videoItem || {};
    const mvid = Number(raw.mvid || raw.rawId || raw.id || 0) || Number(String(raw.rawId || "").split(":").pop());
    if (!mvid) throw new Error("[netease] 缺少 MV mvid");
    const data = await http(`/api/mv/detail?id=${mvid}&idType=mv`);
    const brs = (data && data.data && data.data.brs) || {};
    const order = ["1080", "720", "480", "240"];
    for (const q of order) {
        if (brs[q]) {
            return {
                url: String(brs[q]).replace(/^http:/, "https:"),
                quality: q,
                headers: {
                    "User-Agent":
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
                    Referer: "https://music.163.com/",
                },
            };
        }
    }
    throw new Error("[netease] 该 MV 没有可用清晰度（可能是 VIP 内容）");
}

module.exports = {
    platform: PLATFORM,
    version: "1.0.4",
    author: "FreeTune",
    description: "网易云音乐全能力源：搜索、榜单、歌单、专辑、歌词、评论、播放",
    supportedSearchType: ["music", "album", "artist", "sheet"],
    defaultSearchType: "music",
    hints: {
        importMusicSheet: ["supportedSource"],
    },
    userVariables: [
        {
            key: "cookie",
            name: "登录 Cookie（可选）",
            hint: "不登录也能听免费曲目；填 MUSIC_U 等 Cookie 可提升可用率，卸载插件即删除",
        },
    ],

    async search(query, page, type) {
        const keyword = String(query || "").trim();
        if (!keyword) {
            return { isEnd: true, data: [] };
        }
        try {
            if (type === "album") return await searchAlbum(keyword, page, 30);
            if (type === "artist") return await searchArtist(keyword, page, 30);
            if (type === "sheet") return await searchSheet(keyword, page, 30);
            return await searchSong(keyword, page, 30);
        } catch (error) {
            console.warn("[netease] search failed", error);
            return { isEnd: true, data: [] };
        }
    },

    getMediaSource,
    getMusicInfo,
    getLyric,
    getTopLists,
    getTopListDetail,
    getPlaylistInfo,
    getMusicSheetInfo: getPlaylistInfo,
    getAlbumInfo,
    getMusicComments,
    getMusicMVs,
    getVideoUrl,
};
