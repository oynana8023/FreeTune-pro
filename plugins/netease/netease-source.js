/**
 * FreeTune 音源分包 · 网易云（platform: xf-netease）
 *
 * 分区约定：本文件只做网易云，一份账号只属于这一个平台，不与其他音源共用代码/状态/缓存键。
 *
 * 与第三方包（star_en/ne-source）的差别，全部来自 2026-12 实测：
 *   1) /api/song/detail/?ids=[…] 已返回 400，改用 /api/v3/song/detail?c=[{"id":..}]；
 *   2) /api/playlist/detail?id= 已返回 20001（需要登录），改用 POST /api/v6/playlist/detail；
 *   3) /api/artist/album/<id> 已 404，改用 /api/artist/albums/<id>；
 *   4) 歌词补 tlyric（翻译），不再只回原文；
 *   5) 补评论、歌手写真、歌手搜索、歌手榜（/api/toplist/artist）、全站 MV 流（/api/mv/all）；
 *   6) 失败语义分级：网络/超时抛 NETWORK_ERROR，只有「接口通但确实没词」才返回 null；
 *   7) 登录：网易云扫码是「字符串二维码」（codekey），App 能直接画，四方法齐全。
 *
 * MV 取链：/api/mv/url 与 /api/v1/mv/url 均 404；getVideoUrl 改走 /api/mv/detail 的
 * `brs`（240/480/720 码率 mp4，带签名短时效），按音质就近选链。
 */
const axios = require("axios");
const qs = require("qs");

const PLATFORM = "xf-netease";
const API = "https://music.163.com";
const UA =
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";
const PAGE = 20;
/** 固定 deviceId：登录态与风控都认它，每次随机会让二维码刚扫完就失效 */
const DEVICE = "xfnetease0device";
const ANON_COOKIE = `os=android; appver=8.9.0; deviceId=${DEVICE}; osver=13; channel=netease`;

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

/** App 通过 env 注入用户变量；插件编译期可能没有 env，一律容错 */
function userCookie() {
    try {
        if (typeof env === "undefined" || !env) return "";
        const vars = env.getUserVariables ? env.getUserVariables() : env.userVariables;
        return String((vars && vars.cookie) || "").trim();
    } catch (e) {
        return "";
    }
}

/**
 * 统一请求出口
 * - 匿名也能通的接口带上客服端 Cookie（os/appver/deviceId），这是网易云豁免风控的关键
 * - 用户已登录时用用户 Cookie 覆盖（VIP 取链、账号信息都靠它）
 */
async function request(path, opts = {}) {
    const headers = Object.assign({ "User-Agent": UA, Referer: `${API}/` }, opts.headers || {});
    const ck = userCookie();
    if (opts.noCookie) {
        headers.Cookie = "";
    } else if (ck) {
        headers.Cookie = `${ck}; ${ANON_COOKIE}`;
    } else {
        headers.Cookie = ANON_COOKIE;
    }
    if (opts.form) headers["Content-Type"] = "application/x-www-form-urlencoded";
    let res;
    try {
        res = await axios({
            url: opts.url || `${API}${path}`,
            method: opts.form ? "POST" : opts.method || "GET",
            params: opts.params,
            data: opts.form ? qs.stringify(opts.form) : undefined,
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
        try {
            d = JSON.parse(d);
        } catch (e) {
            d = null;
        }
    }
    if (d && typeof d === "object" && d.code === -462) {
        throw err("触发网易云风控，稍后再试或换网络", "RATE_LIMITED");
    }
    return opts.raw ? res : d;
}

/** 有一条新接口报错时给出可读原因，避免把「参数错」误判成「没数据」 */
function ensureOk(d, what) {
    if (!d || typeof d !== "object") throw err(`${what}返回为空`, "EMPTY_DATA");
    if (d.code && d.code !== 200 && d.code !== 20001) {
        throw err(`${what}接口返回 ${d.code}`, "PLUGIN_ERROR");
    }
    return d;
}

function songToItem(s) {
    const src = s || {};
    const ar = src.ar || src.artists || [];
    const al = src.al || src.album || {};
    const dt = src.dt || src.duration || 0;
    const fee = src.fee === undefined ? 0 : Number(src.fee);
    const trial = src.freeTrialInfo || null;
    return {
        id: `${PLATFORM}:${src.id}`,
        platform: PLATFORM,
        rawId: String(src.id),
        title: src.name || "",
        artist: ar.map((a) => a.name).filter(Boolean).join("、"),
        album: al.name || "",
        artwork: al.picUrl || al.blurPicUrl || "",
        duration: Math.round(dt / 1000),
        fee,
        // 网易 fee：0 免费，1 单曲付费，4 VIP，8 数字专辑付费；非 0 一律不进免费听
        payType: fee !== 0 ? 1 : 0,
        ...(trial
            ? {
                  trial: true,
                  trialSeconds: Math.max(
                      0,
                      Number(trial.end || 0) - Number(trial.start || 0),
                  ) || 30,
              }
            : {}),
    };
}

function albumToItem(a) {
    const src = a || {};
    const artist = (src.artists || [])[0] || src.artist || {};
    return {
        id: `${PLATFORM}-al:${src.id}`,
        platform: PLATFORM,
        rawId: String(src.id),
        title: src.name || "",
        artist: artist.name || "",
        artwork: src.picUrl || src.blurPicUrl || "",
        worksNum: src.size || src.songCount || 0,
        description: src.publishTime
            ? new Date(src.publishTime).toISOString().slice(0, 10)
            : "",
    };
}

function playlistToItem(p) {
    const src = p || {};
    return {
        id: `${PLATFORM}-pl:${src.id}`,
        platform: PLATFORM,
        rawId: String(src.id),
        title: src.name || "",
        artist: (src.creator || {}).nickname || "",
        artwork: src.coverImgUrl || src.picUrl || "",
        worksNum: src.trackCount || src.songCount || src.tracksCount || 0,
        description: src.description || src.copywriter || "",
    };
}

function artistToItem(a, region) {
    const src = a || {};
    const avatar = src.picUrl || src.img1v1Url || "";
    return {
        id: `${PLATFORM}-artist:${src.id}`,
        platform: PLATFORM,
        rawId: String(src.id),
        name: src.name || "",
        avatar,
        worksNum: Number(src.albumSize || 0),
        fans: Number(src.topicPerson || 0),
        description: src.briefDesc || "",
        // 地区由歌手榜 type 反推（华语/欧美/韩国/日本），供二期分类展示
        region: region || undefined,
        // 兼容旧调用：getArtistWorks / getArtistImages 按 title/artist/name 反查
        title: src.name || "",
        artist: src.name || "",
        artwork: avatar,
    };
}

/** 歌手榜 type → 地区标签：1 华语 / 2 欧美 / 3 韩国 / 4 日本；缺省华语 */
function typeToRegion(type) {
    if (type === 2) return "欧美";
    if (type === 3) return "韩国";
    if (type === 4) return "日本";
    return "华语";
}

/** 歌手榜地区归一到网易 toplist/artist 的 type：1 华语 / 2 欧美 / 3 韩国 / 4 日本；缺省华语 */
function artistRegionToType(region) {
    const r = String(region || "").toLowerCase();
    if (!r) return 1;
    if (/欧美|国外|外国|美国|英国|欧美|japan/.test(r) && !/日本|日/.test(r)) return 2;
    if (/韩|korea/.test(r)) return 3;
    if (/日本|日|japan/.test(r)) return 4;
    return 1; // 内地/港台/粤语/华语 均归华语榜
}

function mvToItem(v) {
    const src = v || {};
    const artistName =
        src.artistName ||
        (Array.isArray(src.artists) && src.artists.map((a) => a.name).filter(Boolean).join("、")) ||
        "";
    return {
        id: `${PLATFORM}-mv:${src.id}`,
        platform: PLATFORM,
        rawId: String(src.id),
        title: src.name || "",
        artist: artistName,
        artwork: src.cover || "",
        duration: src.duration ? Math.round(src.duration / 1000) : 0,
        playCount: Number(src.playCount || 0),
        // 取播放链时原样回传（本包 getVideoUrl 待接口恢复后再补）
        raw: src,
    };
}

/** 从条目里抠出网易云数字 id（歌曲/专辑/歌单/歌手共用一个提取器） */
function idOf(item) {
    const raw =
        (item && item.rawId) ||
        String((item && item.id) || "")
            .replace(new RegExp(`^${PLATFORM}-(?:al|pl|artist):`), "")
            .replace(new RegExp(`^${PLATFORM}:`), "");
    return /^\d+$/.test(String(raw || "")) ? String(raw) : "";
}

function paginate(list, page, size = PAGE) {
    const p = Math.max(1, Number(page) || 1);
    const start = (p - 1) * size;
    return { isEnd: start + size >= list.length, data: list.slice(start, start + size) };
}

/** v6 歌单详情：一次拿全量曲目（上限 1000），榜单也用同一接口 */
async function playlistFull(id) {
    const d = ensureOk(
        await request("/api/v6/playlist/detail", { form: { id, n: 1000, s: 0 } }),
        "歌单详情",
    );
    const r = d.playlist || {};
    return {
        meta: {
            id: `${PLATFORM}-pl:${id}`,
            title: r.name || "",
            artwork: r.coverImgUrl || "",
            worksNum: r.trackCount || (r.tracks || []).length,
            description: r.description || "",
            artist: (r.creator || {}).nickname || "",
        },
        songs: (r.tracks || []).map(songToItem),
    };
}

async function albumFull(id) {
    const d = await request(`/api/v1/album/${id}`);
    const al = (d && d.album) || {};
    const songs = (d && d.songs) || [];
    return {
        meta: {
            id: `${PLATFORM}-al:${id}`,
            title: al.name || "",
            artwork: al.picUrl || al.blurPicUrl || "",
            worksNum: songs.length || al.size || 0,
            description: "",
            artist: ((al.artist || (al.artists || [])[0]) || {}).name || "",
        },
        songs: songs.map(songToItem),
    };
}

module.exports = {
    platform: PLATFORM,
    version: "1.1.8",
    name: "网易云音源（夏风分包）",
    author: "夏风Pro",
    description:
        "网易云：搜索（歌曲/专辑/歌手/歌单）/扫码登录/会员取链/歌词含翻译/评论/官方与特色榜单/歌单分类/专辑/歌手作品与写真/链接导入",
    defaultSearchType: "music",
    supportedSearchType: ["music", "album", "artist", "sheet", "lyric"],
    userVariables: [
        {
            key: "cookie",
            name: "网易云 Cookie",
            hint: "扫码登录成功后自动写入；也可以手动粘贴，至少包含 MUSIC_U",
        },
    ],
    abilities: ["搜索", "播放", "歌词", "评论", "榜单", "歌单", "专辑", "歌手", "写真", "登录", "导入"],
    vendors: [
        {
            id: "netease",
            name: "网易云音乐",
            priority: 2,
            abilities: {
                search: 1,
                play: 1,
                lyric: 1,
                comment: 1,
                mv: 0,
                rank: 1,
                sheet: 1,
                album: 1,
                artist: 1,
                login: "qr",
            },
        },
    ],

    /* ------------------------------ 登录 ------------------------------ */

    async getAuthStatus() {
        if (!userCookie()) return { loggedIn: false };
        try {
            const d = await request("/api/nuser/account/get", {
                params: { timestamp: Date.now() },
            });
            const profile = (d && (d.profile || (d.data && d.data.profile))) || null;
            if (!profile) return { loggedIn: false };
            return {
                loggedIn: true,
                nickname: profile.nickname || "",
                avatar: profile.avatarUrl || "",
            };
        } catch (e) {
            // 有 Cookie 但接口抖动：判为已登录，避免首页一天一次的登录提醒被网络问题放大
            return { loggedIn: true };
        }
    },

    async loginQrCreate() {
        const d = await request("/api/login/qrcode/unikey", {
            params: { type: 1, timestamp: Date.now() },
        });
        const key = (d && d.unikey) || "";
        if (!key) throw err("二维码生成失败，稍后再试", "PLUGIN_ERROR");
        return { key, qrUrl: `https://music.163.com/login?codekey=${key}` };
    },

    async loginQrPoll(key) {
        if (!key) return { status: "expired" };
        const res = await request("/api/login/qrcode/client/login", {
            params: { key, type: 1, timestamp: Date.now() },
            raw: true,
        });
        const d = res.data || {};
        const code = Number(d.code);
        if (code === 800) return { status: "expired" };
        if (code === 801) return { status: "waiting" };
        if (code === 802) return { status: "scanned" };
        if (code !== 803) return { status: "failed", message: d.message || `状态码 ${code}` };
        const setCookie = res.headers && (res.headers["set-cookie"] || res.headers["Set-Cookie"]);
        const parts = [];
        if (Array.isArray(setCookie)) {
            setCookie.forEach((raw) => parts.push(String(raw).split(";")[0]));
        } else if (typeof setCookie === "string" && setCookie.trim()) {
            setCookie
                .split(/,(?=[^;]+=)/)
                .forEach((raw) => parts.push(String(raw).split(";")[0].trim()));
        }
        const cookieStr = parts.join("; ");
        if (!/MUSIC_U=/.test(cookieStr)) {
            return {
                status: "failed",
                message: "扫码成功但没拿到 MUSIC_U，请改用「在插件变量里粘贴 Cookie」",
            };
        }
        return { status: "success", credential: cookieStr };
    },

    async logout() {
        // 凭据由 App 落盘/清除，插件侧无本地登录态需要清理
    },

    /* ------------------------------ 搜索 ------------------------------ */

    async search(query, page = 1, type = "music") {
        const kw = String(query || "").trim();
        if (!kw) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const offset = (p - 1) * PAGE;
        if (type === "lyric") return await this.searchLyric(kw, p);
        if (type === "album") {
            const d = await request("/api/search/get/web", {
                params: { s: kw, type: 10, offset, limit: PAGE },
            });
            const albums = ((d.result || {}).albums) || [];
            return { isEnd: albums.length < PAGE, data: albums.map(albumToItem) };
        }
        if (type === "artist") {
            const d = await request("/api/search/get/web", {
                params: { s: kw, type: 100, offset, limit: PAGE },
            });
            const artists = ((d.result || {}).artists) || [];
            return { isEnd: artists.length < PAGE, data: artists.map(artistToItem) };
        }
        if (type === "sheet") {
            const d = await request("/api/search/get/web", {
                params: { s: kw, type: 1000, offset, limit: PAGE },
            });
            const playlists = ((d.result || {}).playlists) || [];
            return { isEnd: playlists.length < PAGE, data: playlists.map(playlistToItem) };
        }
        const d = await request("/api/search/get/web", {
            params: { s: kw, type: 1, offset, limit: PAGE },
        });
        const songs = ((d.result || {}).songs) || [];
        return { isEnd: songs.length < PAGE, data: songs.map(songToItem) };
    },

    /* ------------------------------ 播放 ------------------------------ */

    async getMediaSource(musicItem, quality) {
        const id = idOf(musicItem);
        if (!id) throw err("曲目信息不完整，重新搜索/导入试试", "PLUGIN_ERROR");
        const br = quality === "low" ? 128000 : 320000;
        const d = await request("/api/song/enhance/player/url", {
            params: { id, ids: `[${id}]`, br },
        });
        const row = ((d && d.data) || [])[0] || {};
        if (!row.url) {
            const logged = Boolean(userCookie());
            throw err(
                logged
                    ? "这首歌需要更高会员等级或数字专辑，当前账号拿不到直链"
                    : "这首歌需要会员/数字专辑（扫码登录后按你的会员状态再试）",
                "AUTH_REQUIRED",
            );
        }
        // freeTrialInfo 非空 = 上游只给了试听片段（约 30 秒）。照协议仍把链交出去让播放器能出声，
        // 但明确打上 trial 标记：上层据此知道「这不是完整源」，别再当成换源成功。
        const trial = row.freeTrialInfo || null;
        return {
            url: String(row.url).replace(/^http:/, "https:"),
            headers: { "User-Agent": UA, Referer: `${API}/` },
            quality: br >= 320000 ? "high" : "standard",
            size: row.size || undefined,
            maxAge: row.expi || 300,
            ...(trial
                ? {
                      trial: true,
                      trialSeconds: Math.max(
                          0,
                          Number(trial.end || 0) - Number(trial.start || 0),
                      ) || 30,
                  }
                : {}),
        };
    },

    async getMusicInfo(musicItem) {
        const id = idOf(musicItem);
        if (!id) return null;
        const d = await request("/api/v3/song/detail", {
            params: { c: JSON.stringify([{ id: Number(id) }]) },
        });
        const s = ((d && d.songs) || [])[0];
        return s ? songToItem(s) : null;
    },

    /* ------------------------------ 歌词 ------------------------------ */

    async getLyric(musicItem) {
        const id = idOf(musicItem);
        if (!id) return null;
        const d = await request("/api/song/lyric", {
            params: { id, lv: -1, kv: -1, tv: -1 },
        });
        const lrc = ((d && d.lrc) || {}).lyric || "";
        const trans = ((d && d.tlyric) || {}).lyric || "";
        if (!lrc.trim()) return null;
        const out = { rawLrc: lrc };
        if (trans.trim()) out.translation = trans;
        return out;
    },

    /* ------------------------------ 评论 ------------------------------ */

    async getMusicComments(musicItem, page = 1) {
        const id = idOf(musicItem);
        if (!id) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const d = await request(`/api/v1/resource/comments/R_SO_4_${id}`, {
            params: { limit: PAGE, offset: (p - 1) * PAGE },
        });
        if (!d || (d.code && d.code !== 200)) {
            throw err("评论接口拒绝访问（可能需要登录）", "AUTH_REQUIRED");
        }
        const list = (d.comments || []).slice();
        if (p === 1) (d.hotComments || []).forEach((c) => list.unshift(c));
        return {
            isEnd: (d.comments || []).length < PAGE,
            data: list.map((c) => ({
                id: String(c.commentId || ""),
                nickName: (c.user && c.user.nickname) || "",
                avatar: (c.user && c.user.avatarUrl) || "",
                comment: c.content || "",
                like: c.likedCount || 0,
                createdAt: c.time || 0,
            })),
        };
    },

    /* ------------------------------ 榜单 ------------------------------ */

    async getTopLists() {
        const list = await cached("toplists", 60_000, async () => {
            const d = await request("/api/toplist");
            return ((d && d.list) || []).map((t) => ({
                id: `${PLATFORM}-rank:${t.id}`,
                platform: PLATFORM,
                rawId: String(t.id),
                title: t.name || t.title || "",
                artwork: t.coverImgUrl || "",
                description: t.updateFrequency || t.description || "",
            }));
        });
        const official = ["飙升榜", "新歌榜", "原创榜", "热歌榜"];
        return [
            { title: "官方榜", data: list.filter((t) => official.indexOf(t.title) >= 0) },
            { title: "特色榜", data: list.filter((t) => official.indexOf(t.title) < 0).slice(0, 30) },
        ];
    },

    async getTopListDetail(rank, page = 1) {
        const id = idOf(rank);
        if (!id) return { isEnd: true, musicList: [] };
        const pack = await cached(`rank:${id}`, 60_000, () => playlistFull(id));
        const { isEnd, data } = paginate(pack.songs, page);
        return { isEnd, musicList: data, playlistItem: pack.meta };
    },

    /* ------------------------------ 推荐歌单 ------------------------------ */

    async getRecommendPlaylistTags() {
        return {
            pinned: { id: "__rec", title: "推荐歌单" },
            data: [
                {
                    title: "推荐",
                    data: [
                        { id: "__rec", title: "推荐歌单" },
                        { id: "__new", title: "新碟速报" },
                    ],
                },
                {
                    title: "风格",
                    data: ["民谣", "流行", "摇滚", "电子", "说唱", "轻音乐", "古典", "爵士"].map(
                        (t) => ({ id: `tag:${t}`, title: t }),
                    ),
                },
                {
                    title: "场景",
                    data: ["学习", "夜晚", "清晨", "咖啡店", "旅行", "运动"].map((t) => ({
                        id: `tag:${t}`,
                        title: t,
                    })),
                },
            ],
        };
    },

    async getRecommendPlaylistsByTag(tag, page = 1) {
        const id = String((tag && tag.id) || "");
        const p = Math.max(1, Number(page) || 1);
        if (id === "__rec") {
            const d = await request("/api/personalized/playlist", { params: { limit: 30 } });
            return { isEnd: true, data: ((d && d.result) || []).map(playlistToItem) };
        }
        if (id === "__new") {
            return this.getNewAlbums(1);
        }
        const kw = String((tag && tag.title) || "").trim();
        if (!kw) return { isEnd: true, data: [] };
        const d = await request("/api/search/get/web", {
            params: { s: kw, type: 1000, offset: (p - 1) * 30, limit: 30 },
        });
        const playlists = ((d.result || {}).playlists) || [];
        return { isEnd: playlists.length < 30, data: playlists.map(playlistToItem) };
    },

    /* ------------------------------ 歌单 / 专辑 / 歌手 ------------------------------ */

    async getPlaylistInfo(playlist, page = 1) {
        const id = idOf(playlist);
        if (!id) return { isEnd: true, musicList: [] };
        const isAlbum = String((playlist && playlist.id) || "").indexOf(`${PLATFORM}-al:`) === 0;
        const pack = await cached(`pl:${id}:${isAlbum}`, 60_000, () =>
            isAlbum ? albumFull(id) : playlistFull(id),
        );
        const { isEnd, data } = paginate(pack.songs, page);
        return { isEnd, musicList: data, playlistItem: pack.meta };
    },

    async getAlbumInfo(album, page = 1) {
        const id = idOf(album);
        if (!id) return { isEnd: true, musicList: [] };
        const pack = await cached(`al:${id}`, 60_000, () => albumFull(id));
        const { isEnd, data } = paginate(pack.songs, page);
        return { isEnd, musicList: data, albumItem: { title: pack.meta.title, artwork: pack.meta.artwork } };
    },

    /** 新碟速递：最新专辑流（独立于榜单分组，供首页「最新专辑」板块直接调用） */
    async getNewAlbums(page = 1) {
        const p = Math.max(1, Number(page) || 1);
        const limit = 30;
        const offset = (p - 1) * limit;
        const d = await request("/api/discovery/newAlbum", { params: { limit, offset } });
        const list = (d && d.albums) || [];
        return { isEnd: list.length < limit, data: list.map(albumToItem) };
    },

    async getArtistWorks(artist, page = 1, type = "music") {
        let id = idOf(artist);
        if (!id) {
            const name = (artist && (artist.title || artist.artist || artist.name)) || "";
            if (!name) return { isEnd: true, data: [] };
            const d = await request("/api/search/get/web", {
                params: { s: name, type: 100, offset: 0, limit: 1 },
            });
            const hit = (((d.result || {}).artists) || [])[0];
            if (!hit) return { isEnd: true, data: [] };
            id = String(hit.id);
        }
        const p = Math.max(1, Number(page) || 1);
        if (type === "album") {
            // total=true 才会把 hotAlbums 带出来（不传时只有 artist 元信息）
            const d = await request(`/api/artist/albums/${id}`, {
                params: { limit: 30, offset: (p - 1) * 30, total: true },
            });
            const albums = d.hotAlbums || ((d.artist || {}).albums) || [];
            return { isEnd: albums.length < 30, data: albums.map(albumToItem) };
        }
        if (type !== "music") return { isEnd: true, data: [] };
        const d = await request("/api/v1/artist/songs", {
            params: { id, limit: 50, offset: (p - 1) * 50, order: "hot" },
        });
        const songs = (d && d.songs) || [];
        return { isEnd: !d || !d.more, data: songs.map(songToItem) };
    },

    async getArtistImages(artist) {
        let id = idOf(artist);
        if (!id) {
            const name = (artist && (artist.title || artist.artist || artist.name)) || "";
            if (!name) return { data: [] };
            const d = await request("/api/search/get/web", {
                params: { s: name, type: 100, offset: 0, limit: 1 },
            });
            const hit = (((d.result || {}).artists) || [])[0];
            if (!hit) return { data: [] };
            id = String(hit.id);
        }
        const d = await request(`/api/artist/${id}`);
        const a = (d && d.artist) || {};
        const urls = [a.picUrl, a.img1v1Url, a.coverURL, a.avatar].filter(Boolean);
        return {
            data: urls.map((url, i) => ({
                id: `${id}-${i}`,
                url,
                thumbUrl: url,
                kind: i === 0 ? "photo" : "avatar",
                title: a.name || "",
            })),
        };
    },

    /** 歌手墙：热门歌手榜。options.region 映射地区榜；性别/团体上游未下发，一期留空 */
    async getArtistList(page = 1, options) {
        const p = Math.max(1, Number(page) || 1);
        const limit = 30;
        const offset = (p - 1) * limit;
        const type = artistRegionToType(options && options.region);
        const d = await request("/api/toplist/artist", {
            params: { type, limit, offset },
        });
        const list = (((d && d.list) || {}).artists) || [];
        const region = typeToRegion(type);
        return { isEnd: list.length < limit, data: list.map(a => artistToItem(a, region)) };
    },

    /** MV 墙：全站 MV 流。关键词搜索受风控限制时回退热门流；播放直链待 /api/mv/url 恢复后补 */
    async getMvList(page = 1, keyword) {
        const p = Math.max(1, Number(page) || 1);
        const limit = 20;
        const offset = (p - 1) * limit;
        const kw = String(keyword || "").trim();
        let list = [];
        if (kw) {
            try {
                const s = await request("/api/search/get/web", {
                    params: { s: kw, type: 1004, offset, limit },
                });
                list = ((s.result || {}).mvs) || [];
            } catch (e) {
                list = []; // 风控/空结果回退全站流
            }
        }
        let hasMore = list.length >= limit;
        if (!list.length) {
            const d = await request("/api/mv/all", { params: { limit, offset } });
            list = d.data || [];
            hasMore = Boolean(d.hasMore);
        }
        return { isEnd: !hasMore, data: list.map(mvToItem) };
    },

    /**
     * MV 播放直链：`/api/mv/detail` 的 `brs` 按码率给 mp4（带签名短时效）。
     * `/api/mv/url` 已 404，取链走详情 brs；码率 240/480/720，按音质就近选，取不到返回 null。
     */
    async getVideoUrl(videoItem, quality) {
        const id = idOf(videoItem);
        if (!id) return null;
        const d = await request("/api/mv/detail", { params: { id } });
        const brs = ((d && d.data) || {}).brs || {};
        const keys = Object.keys(brs).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
        if (!keys.length) return null;
        const want = quality === "low" ? 240 : quality === "high" || quality === "super" ? 720 : 480;
        const pick = keys.includes(want)
            ? want
            : keys.reduce((best, k) => (Math.abs(k - want) < Math.abs(best - want) ? k : best), keys[0]);
        const url = String(brs[pick] || "").replace(/^http:/, "https:");
        if (!url) return null;
        return {
            url,
            headers: { "User-Agent": UA, Referer: `${API}/` },
            quality: quality || "standard",
        };
    },

    /** 按歌曲反查 MV：标题 + 歌手名走 1004 MV 搜索；风控/空结果返回空列表 */
    async getMusicMVs(musicItem, page = 1) {
        const title = (musicItem && musicItem.title) || "";
        const artist = (musicItem && musicItem.artist) || "";
        const kw = `${title} ${artist}`.trim();
        if (!kw) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const offset = (p - 1) * PAGE;
        let list = [];
        try {
            const d = await request("/api/search/get/web", {
                params: { s: kw, type: 1004, offset, limit: PAGE },
            });
            list = ((d.result || {}).mvs) || [];
        } catch {
            list = [];
        }
        return { isEnd: list.length < PAGE, data: list.map(mvToItem) };
    },

    /* ------------------------------ 导入 ------------------------------ */

    async importMusicItem(urlLike) {
        const text = String(urlLike || "");
        const url = (text.match(/https?:\/\/[^\s"']+/) || [""])[0].replace(/[),.。，！!？?"'』」]+$/, "");
        if (!url || /playlist|album/.test(url)) return null;
        if (!/163\.(com|cn)|163cn\.(tv|link)/.test(url)) return null;
        let id = "";
        const m = url.match(/[?&#]id=(\d+)/);
        if (m) id = m[1];
        if (!id && /163cn\.(tv|link)/.test(url)) {
            const res = await request("", { url, text: true, timeout: 8000 });
            const html = typeof res.data === "string" ? res.data : JSON.stringify(res.data || "");
            const mm = html.match(/id=(\d+)/);
            if (mm) id = mm[1];
        }
        if (!id) return null;
        return this.getMusicInfo({ rawId: id, id: `${PLATFORM}:${id}` });
    },

    async importPlaylist(urlLike) {
        const text = String(urlLike || "");
        const url = (text.match(/https?:\/\/[^\s"']+/) || [""])[0].replace(/[),.。，！!？?"'』」]+$/, "");
        if (!url || !/163\.(com|cn)|163cn\.(tv|link)/.test(url) || !/playlist/.test(url)) return null;
        const m = url.match(/[?&#]id=(\d+)/);
        if (!m) return null;
        const pack = await playlistFull(m[1]);
        return pack.songs;
    },

    async importMusicSheet(urlLike) {
        const pack = await this.importPlaylist(urlLike);
        if (pack && pack.length) return pack;
        const one = await this.importMusicItem(urlLike);
        return one ? [one] : null;
    },

    /* ------------------------------ 歌词搜索 ------------------------------ */

    /**
     * 按关键词搜歌词候选：网易云没有独立歌词检索，做法是搜歌 → 选中后取词。
     * 返回的候选带 rawId（歌曲 id），getLyricById 直接按它取。
     */
    async searchLyric(keyword, page = 1) {
        const kw = String(keyword || "").trim();
        if (!kw) return { isEnd: true, data: [] };
        const p = Math.max(1, Number(page) || 1);
        const d = await request("/api/search/get", {
            params: { s: kw, type: 1, limit: PAGE, offset: (p - 1) * PAGE },
        });
        const songs = (((d || {}).result || {}).songs) || [];
        return {
            isEnd: songs.length < PAGE,
            data: songs.map(row => ({
                id: `${PLATFORM}-lr:${row.id}`,
                platform: PLATFORM,
                rawId: String(row.id),
                title: row.name || "",
                artist: (row.artists || []).map(a => a.name).filter(Boolean).join("、"),
                duration: Math.round(Number(row.duration || 0) / 1000),
            })),
        };
    },

    async getLyricById(candidate) {
        const id = String((candidate && (candidate.rawId || candidate.id)) || "")
            .replace(new RegExp(`^${PLATFORM}-lr:`), "");
        if (!id) return null;
        return this.getLyric({ rawId: id, id: `${PLATFORM}:${id}` });
    },

    /* ------------------------------ 导出 ------------------------------ */

    /** 同 QQ：没有直链可写，m3u 只带元信息，清单用 txt/json */
    async exportPlaylist(list, format = "txt") {
        const items = Array.isArray(list) ? list : [];
        const fmt = String(format || "txt").toLowerCase();
        const name = `网易云歌单-${new Date().toISOString().slice(0, 10)}`;
        if (!items.length) return { name, format: fmt, content: "" };
        if (fmt === "json") {
            return {
                name,
                format: "json",
                mime: "application/json",
                content: JSON.stringify(
                    items.map(it => ({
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
            items.forEach(it => {
                const sec = Math.max(0, Math.round(Number(it.duration) || 0));
                lines.push(`#EXTINF:${sec},${it.title || ""} - ${it.artist || ""}`);
                lines.push(`# 无直链：${it.platform || PLATFORM} / ${it.id || ""}`);
            });
            return { name, format: "m3u", mime: "audio/x-mpegurl", content: lines.join("\n") };
        }
        return {
            name,
            format: "txt",
            mime: "text/plain",
            content: items.map(it => `${it.title || ""}${it.artist ? ` - ${it.artist}` : ""}`).join("\n"),
        };
    },
};
