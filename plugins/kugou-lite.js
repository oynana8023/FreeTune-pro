/* global env, require, module */
/**
 * 酷狗音乐概念版 · FreeTune 音源插件
 *
 * 定位：独立第三方音源，酷狗概念版（com.kugou.android.lite）接口族。
 * 概念版听歌免费，但要带登录 Cookie（App 设置页登录后自动写入 userVariables.cookie）。
 *
 * 协议要点（实测）：
 * - 概念版身份 appid=3116、clientver=11440，签名盐 LnT6xpN3khm36zse0QzvmgTZ3waWdRSA
 * - signature = MD5(盐 + 按 key 排序的 "k=v" 串 + 请求体 + 盐)
 * - 取播放链 /v5/url 需要 key = MD5(hash + 185672dd44712f60bb1736df5a377e82 + appid + mid + userid)
 *   且必须带登录 token；未登录会回 20028「本次请求需要验证」
 */
const axios = require("axios");
const bigInt = require("big-integer");
const CryptoJS = require("crypto-js");

const APPID = 3116;
const CLIENTVER = 11440;
const SALT = "LnT6xpN3khm36zse0QzvmgTZ3waWdRSA";
const KEY_SALT = "185672dd44712f60bb1736df5a377e82";
const UA = "Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi";
const GATEWAY = "https://gateway.kugou.com";
/* 二维码登录走 H5 域名，签名盐与网关不同；appid 也换成登录用的 1001 */
const WEB_SALT = "NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt";
const QR_BASE = "https://login-user.kugou.com";
const QR_APPID = 1001;
const QR_SRCAPPID = 2919;
const QR_STATUS = { 0: "expired", 1: "waiting", 2: "scanned", 4: "success" };

const md5 = s => CryptoJS.MD5(String(s)).toString(CryptoJS.enc.Hex);

/** 十进制大整数的 mid（酷狗客户端算法：md5(guid) 的十六进制按位转成十进制数） */
const midOf = guid => {
    const digest = md5(guid);
    let big = bigInt(0);
    for (let i = 0; i < digest.length; i += 1) {
        big = big.multiply(16).add(parseInt(digest.charAt(i), 16));
    }
    return big.toString();
};

const randomStr = (len, chars) => {
    const pool = chars || "0123456789abcdefghijklmnopqrstuvwxyz";
    let out = "";
    for (let i = 0; i < len; i += 1) {
        out += pool.charAt(Math.floor(Math.random() * pool.length));
    }
    return out;
};

/**
 * 设备三件套必须是「跨进程固定」的常量，不能用 randomStr 生成。
 *
 * 理由不是风控，是 token 绑定：酷狗的登录 token 与登录时的 dfid/mid 绑定，
 * 服务器会校验「token 属于这台设备」。以前 guid/dfid 每次插件编译（App 重启、插件更新）
 * 都随机换一套，于是「昨天登录好的 token，今天签到回 51002、取链回 AUTH」，
 * 用户只会看到「登录态没同步」这种莫名其妙的话。改成由固定种子派生的常量后，
 * 登录一次就一直有效，直到用户主动退出。
 */
const DEVICE = (() => {
    // 自己算哈希：不依赖 crypto-js（校验沙箱里 CryptoJS.MD5 未必可用），结果同样是确定的
    const mix = text => {
        let h = 0x811c9dc5;
        const chars = "0123456789abcdef";
        let out = "";
        for (let i = 0; i < 32; i += 1) {
            const c = text.charCodeAt(i % text.length) || 7;
            h = (h ^ (c + i * 131)) >>> 0;
            h = (h * 16777619) >>> 0;
            out += chars.charAt(h % 16);
        }
        return out;
    };
    const seed = `freetune-kugou-lite-${APPID}-${CLIENTVER}`;
    return { guid: mix(seed), mid: "", dfid: mix(`${seed}-dfid`).slice(0, 24) };
})();
// 同样不走 CryptoJS：模块求值期 crypto-js 未必就绪（校验沙箱里会直接抛错）
DEVICE.mid = DEVICE.guid.toUpperCase();

/** 从 Cookie 串里取字段（App 登录后写入 "token=xxx; userid=xxx" 形式） */
const parseCookie = raw => {
    const out = {};
    String(raw || "")
        .split(";")
        .forEach(pair => {
            const idx = pair.indexOf("=");
            if (idx <= 0) {
                return;
            }
            const key = pair.slice(0, idx).trim();
            const value = pair.slice(idx + 1).trim();
            if (key) {
                out[key] = value;
            }
        });
    return out;
};

/** 本进程内扫码登录得到的凭据：优先于 env（App 重启后才会通过 userVariables 回推） */
let sessionCookie = null;
const userCookie = () => sessionCookie || parseCookie(envUserCookie());

let cachedCookie = { key: "", value: {} };
function envUserCookie() {
    // env 只在插件求值阶段存在，包一层容错，避免测试环境炸
    // eslint-disable-next-line no-undef
    const raw = (typeof env !== "undefined" && env && env.userVariables
        ? env.userVariables.cookie
        : "") || "";
    if (raw !== cachedCookie.key) {
        cachedCookie = { key: raw, value: parseCookie(raw) };
    }
    return raw;
}

const signatureWith = (salt, params, data) => {
    const str = Object.keys(params)
        .sort()
        .map(key => {
            const value = params[key];
            const text =
                typeof value === "object" && value !== null
                    ? JSON.stringify(value)
                    : value;
            return `${key}=${text}`;
        })
        .join("");
    return md5(`${salt}${str}${data || ""}${salt}`);
};

const signature = (params, data) => signatureWith(SALT, params, data);

/**
 * 登录域名专用请求：走 H5 盐（WEB_SALT），端点成功判定看 data.status/error_code，
 * 不复用网关那套「status!==1 即抛错」，否则二维码接口的 status=1 也会被误判。
 */
const qrRequest = async (path, extra) => {
    const clienttime = Math.floor(Date.now() / 1000);
    const params = Object.assign(
        {
            dfid: DEVICE.dfid,
            mid: DEVICE.mid,
            uuid: "-",
            appid: QR_APPID,
            clientver: CLIENTVER,
            clienttime,
            srcappid: QR_SRCAPPID,
        },
        extra || {}
    );
    params.signature = signatureWith(WEB_SALT, params, "");
    const response = await axios({
        baseURL: QR_BASE,
        url: path,
        method: "GET",
        params,
        headers: { "User-Agent": UA },
        timeout: T.normal,
        validateStatus: () => true,
    });
    const data = response.data;
    if (!data || typeof data !== "object") {
        throw new Error(`[kugou-lite] ${path} 返回异常(HTTP ${response.status})`);
    }
    return data;
};

/**
 * 统一请求：GET 走 query（含签名），POST 走 JSON body（签名里要拼同一串请求体）
 */
/** 读接口短缓存：同一批列表反复滚动/返回时不再重复打网络（取流与 MV 直链不缓存） */
/** 网络时序：所有请求都带硬超时，慢源直接失败，不拖整页 */
const T = {
    fast: 5000, // 小接口：搜索、评论
    normal: 8000, // 常规列表
    slow: 12000, // 大列表、MV 细节
};
const TTL = {
    rank: 5 * 60_000,
    album: 10 * 60_000,
    playlist: 5 * 60_000,
    comment: 60_000,
    url: 10 * 60_000,
};

function memo(key, ttl, loader) {
    const hit = cacheGet(key, ttl);
    if (hit !== undefined) {
        return Promise.resolve(hit);
    }
    return Promise.resolve(loader()).then(value => {
        cacheSet(key, value, ttl);
        return value;
    });
}

function settle(label, loader) {
    return Promise.resolve()
        .then(loader)
        .catch(error => {
            console.warn(`[xiafeng] ${label} failed`, error && error.message);
            return null;
        });
}

const READ_CACHE = new Map();
const READ_CACHE_MAX = 200;
function cacheKeyOf(path, params, body) {
    const clean = {};
    Object.keys(params).forEach(key => {
        if (key !== "signature" && key !== "clienttime") {
            clean[key] = params[key];
        }
    });
    return `${path}|${JSON.stringify(clean)}|${body || ""}`;
}
function cacheGet(key, ttl) {
    const hit = READ_CACHE.get(key);
    if (hit && hit.expire > Date.now()) {
        return hit.value;
    }
    return undefined;
}
function cacheSet(key, value, ttl) {
    if (READ_CACHE.size >= READ_CACHE_MAX) {
        const first = READ_CACHE.keys().next().value;
        if (first !== undefined) READ_CACHE.delete(first);
    }
    READ_CACHE.set(key, { value, expire: Date.now() + ttl });
}

async function request(path, options) {
    const opt = options || {};
    const cookie = userCookie();
    const clienttime = Math.floor(Date.now() / 1000);
    const params = Object.assign(
        {
            dfid: cookie.dfid || DEVICE.dfid,
            mid: cookie.mid || DEVICE.mid,
            uuid: "-",
            appid: APPID,
            clientver: CLIENTVER,
            clienttime,
        },
        opt.params || {},
    );
    if (cookie.token) {
        params.token = cookie.token;
    }
    if (cookie.userid && Number(cookie.userid) !== 0) {
        params.userid = cookie.userid;
    }
    if (opt.signParamsKey) {
        params.key = md5(`${params.appid}${SALT}${params.clientver}${clienttime}`);
    }
    if (opt.encryptKey) {
        params.key = md5(
            `${params.hash || ""}${KEY_SALT}${params.appid}${params.mid}${
                params.userid || 0
            }`,
        );
    }

    let body;
    if (opt.data) {
        if (opt.signParamsKey) {
            opt.data.key = params.key;
        }
        body = JSON.stringify(opt.data);
    }
    if (!opt.skipSignature) {
        params.signature = signature(params, body || "");
    }

    const headers = Object.assign(
        {
            "User-Agent": UA,
            dfid: params.dfid,
            mid: params.mid,
            clienttime: String(clienttime),
            "Content-Type": "application/json",
            Cookie: cookie.token
                ? `token=${cookie.token}; userid=${cookie.userid || 0}`
                : "",
        },
        opt.headers || {},
    );

    const noCachePath =
        path.indexOf("/v5/url") >= 0 ||
        path.indexOf("/v2/interface") >= 0 ||
        path.indexOf("/v1/video") >= 0;
    const ttl = opt.cacheTtl === undefined ? (noCachePath ? 0 : 45_000) : opt.cacheTtl;
    const ck = ttl > 0 ? cacheKeyOf(path, params, body) : "";
    if (ck) {
        const hit = cacheGet(ck, ttl);
        if (hit !== undefined) {
            return hit;
        }
    }
    const response = await axios({
        baseURL: opt.baseURL || GATEWAY,
        url: path,
        method: opt.method || "GET",
        // POST 也必须把参数留在 query：酷狗服务端只从 URL 参数里取参数与 signature，
        // 之前 POST 把参数扔了，导致排行榜/歌单/曲风这些全是未签名请求、一律被拒。
        params: params,
        data: body ? opt.data : undefined,
        headers,
        timeout: opt.timeout || T.normal,
        validateStatus: () => true,
    });
    if (typeof response.data === "string" && response.data.trim().startsWith("<")) {
        throw new Error(`[kugou-lite] ${path} HTTP ${response.status} ${String(response.config && response.config.url)} urlfull=${response.config && response.config.url}?${new URLSearchParams(response.config.params||{}).toString()} base=${response.config && response.config.baseURL} xr=${response.config && response.config.headers && response.config.headers['x-router']}`);
    }
    let data;
    if (typeof response.data === "string") {
        try {
            data = JSON.parse(response.data);
        } catch (e) {
            throw new Error(
                `[kugou-lite] ${path} 非 JSON 响应(HTTP ${response.status})：` +
                    String(response.data).slice(0, 120).replace(/\s+/g, " ")
            );
        }
    } else {
        data = response.data;
    }
    // 网关约定：status=1 成功；短信/契约接口另有 code=200 形式，交给调用处判断
    if (!data || (data.status !== undefined && data.status !== 1)) {
        const message =
            data?.error ||
            data?.error_msg ||
            data?.errmsg ||
            data?.message ||
            ("status=" + data?.status + " errcode=" + (data?.errcode || data?.error_code || ""));
        throw new Error(`[kugou-lite] ${path} ${message}`);
    }
    if (ck) {
        cacheSet(ck, data, ttl);
    }
    return data;
}

/**
 * 封面：酷狗搜索返回的 Image 本身是模板串（http://imge.kugou.com/stdmusic/{size}/xxx.jpg），
 * 优先把 {size} 换成 240；不是模板串时按 hash 兜底拼。
 */
const artworkOf = (image, hash) => {
    const raw = typeof image === "string" ? image : "";
    if (raw.includes("{size}")) {
        return raw.replace("{size}", "240").replace(/^http:/i, "https:");
    }
    if (raw.startsWith("http")) {
        return raw.replace(/^http:/i, "https:");
    }
    return hash ? `https://imge.kugou.com/stdmusic/240/${String(hash).toUpperCase()}.jpg` : "";
};

/** 各种列表行 → FreeTune MusicItem（搜索/榜单/歌单的行结构不一样，统一在这里归一） */
function toMusic(row) {
    const audio = row.audio_info || row.audio || {};
    const albumInfo = row.album_info || row.albuminfo || {};
    const singer = Array.isArray(row.singerinfo) ? row.singerinfo : [];
    const hash =
        row.FileHash ||
        row.hash ||
        audio.hash_128 ||
        audio.hash_320 ||
        audio.hash_flac ||
        "";
    const singers = Array.isArray(row.Singers)
        ? row.Singers.map(item => item.name).filter(Boolean)
        : singer.map(item => item.name).filter(Boolean);
    // 付费标记：privilegeType 1=普通免费曲，2=会员曲，0=无法播放；字段缺失时按普通曲处理（交播放探测）。
    // 兼容搜索/榜单/歌单三种行结构（字段可能落在顶层或 audio 层）。
    const rawPrivilege = row.privilegeType ?? row.privilege_type ?? audio.privilegeType ?? audio.privilege_type;
    const hasPrivilege = rawPrivilege !== undefined && rawPrivilege !== null;
    const privilegeType = hasPrivilege ? Number(rawPrivilege) : 1;
    const payAlias = Number(row.paytype ?? row.pay_type ?? 0);
    const payType = privilegeType === 1 && payAlias === 0 ? 0 : 1;
    let artist =
        singers.join("、") ||
        row.author_name ||
        row.SingerName ||
        row.Singer ||
        row.singername ||
        "";
    let title =
        row.SongName ||
        row.songname ||
        row.FileName ||
        row.filename ||
        row.name ||
        "";
    // 歌单行 name 形如 "上传者 - 歌名"；搜索行 filename 形如 "歌名 - 歌手"
    if (!row.SongName && !row.songname && title.includes(" - ")) {
        const parts = title.split(" - ");
        if (artist && parts[0] === artist) {
            title = parts.slice(1).join(" - ");
        } else if (!artist) {
            artist = parts[0];
            title = parts.slice(1).join(" - ");
        } else {
            title = parts[0];
        }
    }
    const cover =
        row.Image ||
        row.AlbumImage ||
        albumInfo.sizable_cover ||
        albumInfo.cover ||
        row.cover ||
        row.union_cover ||
        "";
    const duration = row.Duration
        ? row.Duration * 1000
        : row.timelen || audio.duration_128 || 0;
    return {
        id: `kugou-lite:${hash}`,
        source: "kugou-lite",
        title: title || "未知歌曲",
        artist,
        album: row.AlbumName || albumInfo.albumname || row.album_name || "",
        artwork: artworkOf(cover, hash),
        duration,
        payType,
        rawId: hash,
        khash: hash,
        mixsongid: Number(row.mixsongid || row.add_mixsongid || row.MixSongID || 0) || undefined,
        albumId: Number(row.AlbumID || row.AlbumId || row.album_id || 0),
        albumAudioId: Number(
            row.EMixSongID ||
                row.MixSongID ||
                row.mixsongid ||
                row.add_mixsongid ||
                row.album_audio_id ||
                row.audio_id ||
                0,
        ),
    };
}

function toSheet(row) {
    return {
        id: `kugou-lite-sheet:${row.specialid || row.global_collection_id || row.global_collectionid}`,
        source: "kugou-lite",
        title: row.specialname || row.name || "酷狗歌单",
        artist: row.nickname || row.username || "酷狗音乐",
        artwork: artworkOf(row.img || row.imgurl || row.pic || row.flexible_cover),
        worksNum: row.songcount || row.percount || row.total || row.collectcount || 0,
        rawId:
            row.global_collection_id ||
            row.global_collectionid ||
            row.specialid ||
            "",
        specialId: row.specialid || 0,
    };
}

function toAlbum(row) {
    return {
        id: `kugou-lite-album:${row.albumid || row.album_id}`,
        source: "kugou-lite",
        title: row.albumname || row.album_name || "酷狗专辑",
        artist: row.singername || row.author_name || "",
        artwork: artworkOf(row.img || row.album_image),
        worksNum: row.songcount || 0,
        rawId: String(row.albumid || row.album_id || ""),
        publishDate: row.publish_time || "",
    };
}

function toArtist(row) {
    return {
        id: `kugou-lite-artist:${row.singerid || row.author_id}`,
        source: "kugou-lite",
        platform: "kugou-lite",
        name: row.singername || row.author_name || "酷狗歌手",
        avatar: row.img || row.avatar || "",
        worksNum: row.songcount || 0,
        rawId: String(row.singerid || row.author_id || ""),
        fans: row.fanscount || 0,
    };
}

/* ------------------------------ 搜索 ------------------------------ */

async function searchSong(keyword, page, pagesize) {
    const data = await request("/v2/search/song", {
        params: {
            keyword,
            page,
            pagesize,
            platform: "AndroidFilter",
            iscorrection: 1,
            privilegefilter: 0,
            area_code: 1,
            dopicfull: 1,
            clientver: 201,
        },
        headers: { "x-router": "complexsearch.kugou.com" },
    });
    const lists = (data.data && data.data.lists) || [];
    return {
        isEnd: lists.length < pagesize,
        data: lists.map(toMusic).filter(item => item.rawId),
    };
}

async function searchAlbum(keyword, page, pagesize) {
    const data = await request("/v1/search/album", {
        params: {
            keyword,
            page,
            pagesize,
            platform: "AndroidFilter",
            iscorrection: 1,
            category: 1,
            sorttype: 0,
            searchsong: 0,
            clientver: 201,
        },
        headers: { "x-router": "complexsearch.kugou.com" },
    });
    const lists = (data.data && data.data.lists) || [];
    return {
        isEnd: lists.length < pagesize,
        data: lists.map(toAlbum),
    };
}

async function searchArtist(keyword, page, pagesize) {
    const data = await request("/v1/search/author", {
        params: {
            keyword,
            page,
            pagesize,
            platform: "AndroidFilter",
            iscorrection: 1,
            clientver: 201,
        },
        headers: { "x-router": "complexsearch.kugou.com" },
    });
    const lists = (data.data && data.data.lists) || [];
    return {
        isEnd: lists.length < pagesize,
        data: lists.map(toArtist),
    };
}

async function searchSheet(keyword, page, pagesize) {
    const data = await request("/v1/search/special", {
        params: {
            keyword,
            page,
            pagesize,
            platform: "AndroidFilter",
            iscorrection: 1,
            clientver: 201,
        },
        headers: { "x-router": "complexsearch.kugou.com" },
    });
    const lists = (data.data && data.data.lists) || [];
    return {
        isEnd: lists.length < pagesize,
        data: lists.map(toSheet),
    };
}

async function searchMv(keyword, page, pagesize) {
    const data = await request("/v1/search/mv", {
        params: {
            keyword,
            page,
            pagesize,
            platform: "AndroidFilter",
            iscorrection: 1,
            clientver: 201,
        },
        headers: { "x-router": "complexsearch.kugou.com" },
    });
    const lists = (data.data && data.data.lists) || [];
    return {
        isEnd: lists.length < pagesize,
        data: lists.map(row => ({
            id: `kugou-lite-mv:${row.MvHash || row.hash}`,
            source: "kugou-lite",
            title: row.MvName || row.SongName || "酷狗 MV",
            artist: row.SingerName || "",
            artwork: artworkOf(row.Image || row.MvHash),
            duration: (row.Duration || 0) * 1000,
            rawId: row.MvHash || row.hash || "",
        })),
    };
}

/* MV 墙：无关键词时按热门词池轮换，保证「换一批」能随机出新内容 */
const MV_TRENDING_KEYWORDS = [
    "流行", "华语", "粤语", "欧美", "日韩",
    "说唱", "民谣", "摇滚", "情歌", "影视OST",
];

async function getMvList(page, keyword) {
    const currentPage = page || 1;
    const pagesize = 12;
    const kw =
        String(keyword || "").trim() ||
        MV_TRENDING_KEYWORDS[Math.floor(Math.random() * MV_TRENDING_KEYWORDS.length)];
    return await searchMv(kw, currentPage, pagesize);
}

/* ------------------------------ 播放 ------------------------------ */

const QUALITY_MAP = {
    low: 128,
    standard: 128,
    high: 320,
    super: 1000,
};

/** 无酷狗 hash 的歌（QQ/网易云榜单里来的）：按歌名 + 歌手在酷狗严格找同一首，再取链 */
async function kgPlaybackBySearch(item, quality) {
    try {
        const title = String((item && item.title) || "").trim();
        if (!title) return null;
        const artist = String((item && item.artist) || "").split(/[、,，/&]/)[0].trim();
        const res = await searchSong(`${title} ${artist}`.trim(), 1, 10);
        const rows = (res && res.data) || [];
        const hit = rows.find(row => {
            if (neNorm(row.title) !== neNorm(title)) return false;
            if (!artist) return true;
            const ra = neNorm(String(row.artist || "").split(/[、,，/&]/)[0]);
            return ra === neNorm(artist) || ra.includes(neNorm(artist)) || neNorm(artist).includes(ra);
        });
        if (!hit || !hit.rawId) return null;
        return await getMediaSource({ ...hit, rawId: hit.rawId }, quality);
    } catch (e) {
        return null;
    }
}

async function getMediaSource(musicItem, quality) {
    const cacheId =
        (musicItem && (musicItem.neId || musicItem.rawId || musicItem.khash)) || "";
    const cacheKey = `src:${String(cacheId)}:${quality || "standard"}`;
    const cachedSrc = cacheGet(cacheKey, TTL.url);
    if (cachedSrc) {
        return cachedSrc;
    }
    const result = await resolveMediaSource(musicItem, quality);
    if (result && result.url) {
        cacheSet(cacheKey, result, TTL.url);
    }
    return result;
}

/**
 * 把「为什么取不到」拼成一句人话给上层。
 * 三种情况用户能做的事完全不同：
 *  - 两家都搜不到同一首 → 这歌就没有，换歌；
 *  - 网易云有这歌但要会员/无版权 → 换源没用，得换歌或换平台；
 *  - 酷狗回版权/地区码 → 换音质或换源都可能救。
 */
function explainNoSource(state) {
    const parts = [];
    const s = state || {};
    if (s.kgErr) parts.push(`酷狗回「${String(s.kgErr).slice(0, 60)}」`);
    if (s.reason === "locked") parts.push("网易云有这首但要会员或无版权");
    else if (s.reason === "trial") parts.push("网易云只给 30 秒试听（要会员）");
    else if (s.reason === "notfound") parts.push("网易云没搜到同一首（未收录）");
    else if (s.reason === "error") parts.push("网易云接口异常");
    return parts.length ? parts.join(" · ") : "两家都没有原声";
}

async function resolveMediaSource(musicItem, quality) {
    // 失败原因收集器：一进来就带着，各个兜底分支往里面填，最后拼成一句可读原因
    const state = {};
    const fail = msg => {
        const err = new Error(`[夏风Pro] ${msg}（${explainNoSource(state)}）`);
        err.code = "EMPTY_DATA";
        return err;
    };
    /*
     * 先看 id 前缀：网易云来的曲目 id 形如 `netease:3460493895`，
     * 以前一律先走「酷狗按歌名搜索」再回落网易云，实测这一跳白吃掉 2s（2560ms → 525ms）。
     * 前缀已经是网易云就直接取链，跳过酷狗搜索。
     */
    const idPrefixHit = /^netease:(\d+)$/.exec(String((musicItem && musicItem.id) || ""));
    if (idPrefixHit || (musicItem && musicItem.neId)) {
        /*
         * 网易云来的曲目：先问已登录的酷狗概念版有没有同一首完整版，再回网易云。
         * 原因很实际——网易云对会员曲只回 30 秒试听，而酷狗概念版登录后往往能直接给完整链；
         * 以前这里直接走网易云，等于把「换完整源」的机会白白跳过。
         * 没登录态就跳过这一步（酷狗取链本来就要求登录，问了也只是白等一个超时）。
         */
        if (userCookie().token) {
            const byKugou = await kgPlaybackBySearch(musicItem, quality).catch(() => null);
            if (byKugou && byKugou.url) return byKugou;
        }
        const neId = idPrefixHit ? idPrefixHit[1] : String(musicItem.neId);
        const ne = await neUrlById(neId, quality, undefined, state, Number(musicItem.duration) || 0);
        if (ne) return ne;
        throw fail("这首歌网易云没给原声");
    }
    const rawHash = musicItem.rawId || musicItem.khash || "";
    if (!rawHash) {
        const kg = await kgPlaybackBySearch(musicItem, quality);
        if (kg) return kg;
        const alt0 = await neFallbackSource(musicItem, quality, state);
        if (alt0) return alt0;
        throw fail("这首歌在酷狗和网易云都没找到");
    }
    if (!userCookie().token) {
        const alt = await neFallbackSource(musicItem, quality, state);
        if (alt) {
            return alt;
        }
        const why =
            state.reason === "trial"
                ? "网易云对这首只给 30 秒试听"
                : "这家暂时没给完整源";
        throw new Error(
            `[kugou-lite] 拿不到完整版：${why}；请到 设置→酷狗概念版 点一次“重新推送登录态”再试`,
        );
    }
    const hash = String(rawHash).toUpperCase();
    const base = {
        album_id: Number(musicItem.albumId || 0),
        area_code: 1,
        hash,
        ssa_flag: "is_fromtrack",
        version: 11430,
        page_id: 967177915,
        album_audio_id: Number(musicItem.albumAudioId || 0),
        behavior: "play",
        pid: 411,
        cmd: 26,
        pidversion: 3001,
        IsFreePart: 0,
        ppage_id: "356753938,823673182,967485191",
        cdnBackup: 1,
        module: "",
        clientver: 11430,
    };
    const qualities = quality === "low" ? [128] : [128, 320];
    let lastError = "";
    /*
     * 两档音质并发拿链：以前是 128 失败再等 320，两档各 8s 超时 → 一首歌最长白等 16s，
     * 切歌长尾就是这么叠出来的。并发后最坏只等一次超时，且能拿到 320 就用 320（音质不降级）。
     * 任一档先回 url 即返回：Promise.any 语义，但要在结果里保真「到底哪一档成功了」。
     */
    const attempts = qualities.map(q =>
        request("/v5/url", {
            baseURL: "https://trackercdn.kugou.com",
            params: Object.assign({}, base, { quality: q }),
            encryptKey: true,
            headers: { "x-router": "trackercdn.kugou.com" },
        })
            .then(data => {
                const url =
                    (Array.isArray(data.url) ? data.url[0] : data.url) || "";
                if (!url) {
                    throw new Error(
                        data.error || data.errmsg || `errcode=${data.errcode}`,
                    );
                }
                return { q, url };
            })
            .catch(error => {
                throw error;
            }),
    );
    const results = await Promise.allSettled(attempts);
    // 优先取高码率：320 成功就用 320，只有 128 就用 128
    const hit = results
        .filter(r => r.status === "fulfilled" && r.value && r.value.url)
        .map(r => r.value)
        .sort((a, b) => b.q - a.q)[0];
    if (hit) {
        return {
            url: hit.url,
            headers: { "User-Agent": UA },
            quality: hit.q >= 320 ? "high" : "standard",
        };
    }
    lastError =
        (results.find(r => r.status === "rejected")?.reason?.message) ||
        lastError ||
        "errcode=unknown";
    state.kgErr = lastError;
    const alt = await neFallbackSource(musicItem, quality, state);
    if (alt) {
        return alt;
    }
    throw fail("这首歌取不到原声");
}

/* ------------------------------ MV ------------------------------ */

/** MV 接口走独立请求（openapi/trackermv 对网关参数较敏感，这里直接按客户端格式发） */
async function mvRequest(url, { baseURL, params, data, headers }) {
    const cookie = await ensureUserid(userCookie());
    const clienttime = Math.floor(Date.now() / 1000);
    const query = Object.assign(
        {
            dfid: cookie.dfid || DEVICE.dfid,
            mid: cookie.mid || DEVICE.mid,
            uuid: "-",
            appid: APPID,
            clientver: CLIENTVER,
            clienttime,
            ...(cookie.token ? { token: cookie.token } : {}),
            ...(cookie.userid && Number(cookie.userid) ? { userid: cookie.userid } : {}),
        },
        params || {},
    );
    if (params && params.hash && !params.key) {
        query.key = md5(
            `${params.hash}${KEY_SALT}${query.appid}${query.mid}${
                query.userid || 0
            }`,
        );
    }
    const body = data ? JSON.stringify(data) : "";
    query.signature = signature(query, body);
    const res = await axios({
        baseURL,
        url,
        method: data ? "POST" : "GET",
        params: query,
        data: data || undefined,
        headers: Object.assign(
            {
                "User-Agent": UA,
                dfid: query.dfid,
                mid: query.mid,
                clienttime: String(clienttime),
                "Content-Type": "application/json",
                ...(cookie.token
                    ? { Cookie: `token=${cookie.token}; userid=${cookie.userid || 0}` }
                    : {}),
            },
            headers || {},
        ),
        timeout: 15000,
        validateStatus: () => true,
    });
    if (typeof res.data === "string") {
        throw new Error(`[kugou-lite] ${url} HTTP ${res.status}`);
    }
    if (!res.data || res.data.status !== 1) {
        throw new Error(
            `[kugou-lite] ${url} ${res.data?.error || res.data?.message || "接口异常"}`,
        );
    }
    return res.data;
}

/** 一首歌对应的 MV（按 album_audio_id 精确查，酷狗自己映射，不会串台） */
async function kugouMusicMVs(musicItem, page) {
    const albumAudioId = Number(musicItem.albumAudioId || 0);
    if (!albumAudioId) {
        // 跨源歌曲没有 album_audio_id：退回关键词搜 MV（需要登录态）
        const keyword = `${musicItem.title || ""} ${
            String(musicItem.artist || "").split(/[、,，/]/)[0]
        }`.trim();
        if (!keyword) return { isEnd: true, data: [] };
        try {
            const res = await searchMv(keyword, 1, 12);
            const norm = v =>
                String(v || "")
                    .replace(/[\s\u3000]/g, "")
                    .replace(/[（(【][^)）】]*[)）】]/g, "")
                    .toLowerCase();
            const t = norm(musicItem.title);
            const filtered = (res.data || []).filter(row => {
                const mt = norm(row.title);
                if (!t || !mt) return false;
                return mt === t || mt.includes(t) || t.includes(mt);
            });
            return {
                isEnd: true,
                data: (filtered.length ? filtered : res.data || []).slice(0, 6).map(row => ({
                    ...row,
                    source: "kugou-lite-mv",
                    video_id: row.rawId,
                })),
            };
        } catch (error) {
            console.warn("[kugou-lite] mv keyword fallback failed", error);
            return { isEnd: true, data: [] };
        }
    }
    try {
        const data = await mvRequest("/kmr/v1/audio/mv", {
            baseURL: "https://openapi.kugou.com",
            data: { data: [{ album_audio_id: String(albumAudioId) }] },
            headers: { "x-router": "openapi.kugou.com", "KG-TID": 38 },
        });
        const first = (data && data.data && data.data[0]) || [];
        const rows = Array.isArray(first) ? first : [first];
        return {
            isEnd: true,
            data: rows
                .filter(row => row && row.video_id)
                .map(row => ({
                    id: `kugou-lite-mv:${row.video_id}`,
                    source: "kugou-lite-mv",
                    rawId: String(row.video_id),
                    title: row.mv_name || musicItem.title,
                    artist: row.singer || musicItem.artist,
                    artwork: String(row.hdpic || row.thumb || "").replace(
                        "{size}",
                        "480",
                    ),
                    duration: row.duration || 0,
                    playCount: row.play_times || row.hit || 0,
                    publishTime: row.publish_time || "",
                    musicItem,
                    raw: row,
                })),
        };
    } catch (error) {
        console.warn("[kugou-lite] getMusicMVs failed", error);
        return { isEnd: true, data: [] };
    }
}

/** 已知 MV hash 时直接取直链（trackermv 接口同样要签名参数） */
async function fetchMvByHash(hash) {
    const data = await mvRequest("/v2/interface/index", {
        baseURL: "https://trackermv.kugou.com",
        params: { backupdomain: 1, cmd: 123, ext: "mp4", ismp3: 0, hash, pid: 1, type: 1 },
        headers: { "x-router": "trackermv.kugou.com" },
    });
    const entry =
        (data.data && data.data[String(hash).toLowerCase()]) ||
        (data.data && data.data[hash]) ||
        {};
    const url = entry.downurl || (entry.backupdownurl || [])[0] || "";
    if (!url) {
        throw new Error("[kugou-lite] 该 MV 暂时无法播放（版权受限或链接失效）");
    }
    return { url, headers: { "User-Agent": UA, Referer: "https://www.kugou.com/" } };
}

/** MV 多源：酷狗优先，酷狗拿不到同一首的 MV 时落网易云 */
async function getMusicMVs(musicItem, page) {
    try {
        const r = await kugouMusicMVs(musicItem, page);
        if (r && r.data && r.data.length) {
            return r;
        }
    } catch (e) {
        console.warn("[kugou-lite] kugou mv failed", e);
    }
    return await neMusicMVs(musicItem, page);
}

/** 取 MV 播放直链：video_id → 清晰度 hash → 带签名的 mp4 地址（每次现取） */
async function getVideoUrl(videoItem, quality) {
    const raw = (videoItem && videoItem.raw) || videoItem || {};
    const videoId = raw.video_id || raw.videoId || videoItem.rawId;
    const sourceTag = String(raw.source || videoItem.source || "");
    if (sourceTag === "netease_mv" || String(videoId || "").startsWith("ne_mv:")) {
        return neVideoUrl(videoItem, quality);
    }
    if (!videoId) {
        throw new Error("[kugou-lite] 缺少 MV video_id");
    }
    const cookie = userCookie();
    // 关键词搜到的 MV 只有 32 位 hash，没有 video_id：直接走 trackermv 取链
    if (/^[0-9a-fA-F]{32}$/.test(String(videoId))) {
        return fetchMvByHash(String(videoId));
    }
    const clienttime = Math.floor(Date.now() / 1000);
    const detail = await mvRequest("/v1/video", {
        baseURL: GATEWAY,
        data: {
            appid: APPID,
            clientver: CLIENTVER,
            clienttime,
            mid: cookie.mid || DEVICE.mid,
            uuid: "-",
            dfid: cookie.dfid || DEVICE.dfid,
            ...(cookie.token ? { token: cookie.token } : {}),
            key: md5(`${APPID}${SALT}${CLIENTVER}${clienttime}`),
            show_resolution: 1,
            data: [{ video_id: String(videoId) }],
        },
        headers: { "x-router": "kmr.service.kugou.com" },
    });
    const info = (detail && detail.data && detail.data[0]) || {};
    const preferHd = quality !== "low";
    const hash = preferHd
        ? info.hd_hash || info.qhd_hash || info.sd_hash
        : info.sd_hash || info.hd_hash;
    if (!hash) {
        throw new Error("[kugou-lite] 该 MV 没有可用的清晰度");
    }
    const data = await mvRequest("/v2/interface/index", {
        baseURL: "https://trackermv.kugou.com",
        params: {
            backupdomain: 1,
            cmd: 123,
            ext: "mp4",
            ismp3: 0,
            hash,
            pid: 1,
            type: 1,
        },
        headers: { "x-router": "trackermv.kugou.com" },
    });
    const entry =
        (data.data && data.data[String(hash).toLowerCase()]) ||
        (data.data && data.data[hash]) ||
        {};
    const url = entry.downurl || (entry.backupdownurl || [])[0] || "";
    if (!url) {
        throw new Error("[kugou-lite] 该 MV 暂时无法播放（版权受限或链接失效）");
    }
    return {
        url,
        headers: { "User-Agent": UA, Referer: "https://www.kugou.com/" },
    };
}


/* ==================== 网易云兜底（同一扩展包内，不额外挂插件） ==================== */

const NE_BASE = "https://music.163.com";
const NE_UA =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

async function neHttp(path, { method = "GET", params, data } = {}) {
    const res = await axios({
        url: `${NE_BASE}${path}`,
        method,
        params,
        data,
        timeout: T.normal,
        headers: {
            "User-Agent": NE_UA,
            Referer: `${NE_BASE}/`,
            Cookie: "os=pc; appver=2.9.7",
            ...(method === "POST"
                ? { "Content-Type": "application/x-www-form-urlencoded" }
                : {}),
        },
        validateStatus: () => true,
    });
    const payload = res.data;
    if (payload && typeof payload === "object" && payload.code === -462) {
        throw new Error("网易云风控拦截(-462)：当前网络被要求验证，换网络或在 App 内登录网易云后再试");
    }
    return payload;
}

const neNorm = v =>
    String(v || "")
        .replace(/[\s\u3000]/g, "")
        .replace(/[（(【][^)）】]*[)）】]/g, "")
        .replace(/[·・\-—_]/g, "")
        .toLowerCase();

const neArtistKey = v =>
    neNorm(String(v || "").split(/[、,，/&]/)[0]);

/** 歌名 + 歌手严格同源匹配：只在完全同名、且歌手对得上时才换源，绝不拿翻唱顶替 */
function neSameSong(item, row) {
    const t = neNorm(item.title);
    const rt = neNorm(row.name);
    if (!t || !rt || t !== rt) return false;
    const a = neArtistKey(item.artist);
    const singers = ((row.artists || row.ar || [])[0] || {}).name || row.artist || "";
    const b = neArtistKey(singers);
    /*
     * 两边歌手都要有：以前「有一边缺歌手就当同一首」放行了大量错配，
     * 同名不同人的歌被认领成同一首，出来的歌词/音源是别人的——
     * 用户原话是「没有就是没有，不要拿别的歌来替」。
     * 缺歌手的一律不放行（微信/QQ 来路不明的条目本来就该谨慎）。
     */
    if (!a || !b) return false;
    return a === b || a.includes(b) || b.includes(a);
}

/** 网易云搜索兜底：官方 search 接在数据中心 IP/风控下会回 -462，这里再走一层公开检索 */
async function neSearchViaVkeys(keyword) {
    try {
        const res = await axios({
            url: "https://api.vkeys.cn/v2/music/netease",
            method: "GET",
            params: { word: keyword },
            timeout: 12000,
            headers: { "User-Agent": NE_UA },
            validateStatus: () => true,
        });
        const rows = (res.data && res.data.data) || [];
        return rows
            .filter(row => row && row.id && row.song)
            .map(row => ({ id: row.id, name: row.song, artists: [{ name: row.singer || "" }], vkeys: true }));
    } catch (e) {
        return [];
    }
}

async function neSearchSongId(item) {
    const title = String(item.title || "").trim();
    if (!title) return null;
    const artist = String(item.artist || "").split(/[、,，/]/)[0].trim();
    const keyword = `${title} ${artist}`.trim();
    // 官方搜索与公开检索并行，谁先回可用结果就用谁，避免串行等待
    const [official, mirror] = await Promise.all([
        settle("ne search", async () => {
            const body = `s=${encodeURIComponent(keyword)}&type=1&offset=0&limit=10&total=true`;
            const data = await neHttp("/api/search/get/web", {
                method: "POST",
                params: { s: keyword, type: 1, offset: 0, limit: 10, total: true },
                data: body,
            });
            return (data && data.result && data.result.songs) || [];
        }),
        settle("ne mirror", () => neSearchViaVkeys(keyword)),
    ]);
    const songs = (official && official.length ? official : mirror) || [];
    const hit = songs.find(row => neSameSong(item, row));
    return hit || null;
}

/** 从搜索命中行取封面：老接口字段是 album.artist.picUrl（artist 名下有 picUrl），新接口是 al.picUrl */
function neHitArtwork(row) {
    const r = row || {};
    const raw =
        (r.al && r.al.picUrl) ||
        (r.album && r.album.picUrl) ||
        (r.album && r.album.artist && r.album.artist.picUrl) ||
        "";
    const url = String(raw || "");
    if (!url) return "";
    return url.startsWith("http://") ? `https://${url.slice(7)}` : url;
}

/** 播放兜底：只在网易云有同一首歌时才给链，没有就返回 null（上层判断无原声） */
async function neMetingUrl(id) {
    try {
        const res = await axios({
            url: "https://api.injahow.cn/meting/",
            method: "GET",
            params: { server: "netease", type: "url", id },
            timeout: 12000,
            maxRedirects: 5,
            headers: { "User-Agent": NE_UA },
            validateStatus: () => true,
        });
        const finalUrl =
            (res.request && res.request.res && res.request.res.responseUrl) ||
            "";
        if (finalUrl && /music\.126\.net/.test(finalUrl)) {
            return finalUrl;
        }
    } catch (e) {
        /* 落空 */
    }
    return "";
}

/**
 * 取网易云直链。第三个之后的 `state` 用来回传「为什么取不到」：
 * 上层要把「没收录」「有但要会员」「接口异常」三种情况说给用户听，
 * 以前一律返回 null，用户只看到一句「没有原声」，其实该做的事完全不同。
 */

/**
 * 这条链是不是「只给了片段」。
 * 判据：声明时长 ≥90s 时，按 64kbps（8000 字节/秒）估算字节下限，
 * 实际体积远小于它 = 试听片段（VIP 曲普遍只回 ~30 秒）。
 * 拿不到体积（HEAD 不支持 / chunked）时按「不确定」放行，不误杀。
 */
async function isTrialUrl(url, declaredSec) {
    const want = Number(declaredSec) >= 90 ? Number(declaredSec) * 8000 : 0;
    if (!url || !want) return false;
    try {
        const res = await axios({
            url,
            method: "HEAD",
            headers: { "User-Agent": NE_UA, Referer: `${NE_BASE}/` },
            maxRedirects: 5,
            timeout: 6000,
            validateStatus: () => true,
        });
        const size = Number(
            (res.headers && (res.headers["content-length"] || res.headers["Content-Length"])) || 0,
        );
        return size > 0 && size < want;
    } catch (e) {
        return false;
    }
}

async function neUrlById(id, quality, artwork, state, declaredSec = 0) {
    const mark = r => {
        if (state && !state.reason) state.reason = r;
        return null;
    };
    try {
        const hit = cacheGet(`neurl:${id}`, TTL.url);
        if (hit) return hit;
        const outer = `${NE_BASE}/song/media/outer/url?id=${encodeURIComponent(id)}.mp3`;
        try {
            const res = await axios.request({
                url: outer,
                method: "HEAD",
                headers: { "User-Agent": NE_UA, Referer: `${NE_BASE}/` },
                maxRedirects: 5,
                timeout: 6000,
                validateStatus: () => true,
            });
            const resolved =
                (res.request && res.request.res && res.request.res.responseUrl) ||
                (res.config && res.config.url) ||
                "";
            const size = Number(
                (res.headers && (res.headers["content-length"] || res.headers["Content-Length"])) || 0,
            );
            // 官方外链对 VIP/无版权曲回 200 + 几百字节的错误页，必须看体积，别把假链接交给播放器
            /*
             * 试听识别：VIP 曲的外链是「30 秒片段」，体积正常、状态 200，光看 50KB 门槛会把它当完整版。
             * 用声明时长估个下限（64kbps ≈ 8000 字节/秒）：远小于它 = 只给了片段。
             * 宁可判失败交给下一级，也不能把 30 秒当成「已换到完整源」骗上层。
             */
            const expectBytes = Number(declaredSec) >= 90 ? Number(declaredSec) * 8000 : 0;
            if (expectBytes && size > 0 && size < expectBytes) {
                if (state) state.reason = "trial";
                return null;
            }
            if (resolved && !/\/404$/.test(resolved) && size > 50000) {
                return {
                    url: resolved,
                    headers: { "User-Agent": NE_UA, Referer: `${NE_BASE}/` },
                    quality: "standard",
                    originSource: "netease",
                    swapped: true,
                    // 把「这链是哪首曲子出的」交出去：歌词 / 评论按 id 直取，不再猜歌名
                    originId: String(id),
                    ...(artwork ? { originArtwork: artwork } : {}),
                };
            }
        } catch (e) {
            /* 继续走公开解析 */
        }
        const meting = await neMetingUrl(id);
        if (meting) {
            // 第三方解析回的也是同一份 CDN 音频：体积不够就是碎片，不能当完整源
            if (await isTrialUrl(meting, declaredSec)) {
                return mark("trial");
            }
            return {
                url: meting,
                headers: { "User-Agent": NE_UA, Referer: `${NE_BASE}/` },
                quality: "standard",
                originSource: "netease",
                swapped: true,
                originId: String(id),
                ...(artwork ? { originArtwork: artwork } : {}),
            };
        }
        /*
         * 官方外链对无版权/VIP 曲回 200 + 几百字节错误页。以前这里**照样把 outer 交出去**，
         * 原生拿到 HTML/JSON 直接 E_DECODE（真机日志里 `PARSING_CONTAINER_UNSUPPORTED` 全是这类），
         * 用户看到的是「能取到链却播放失败」。
         * 交不出真音频就不交：返回 null，让上层换源或如实报「该曲网易云要会员/无版权」。
         */
        return mark("locked");
    } catch (e) {
        return mark("error");
    }
}

async function neFallbackSource(item, quality, state) {
    if (state && !state.reason) state.reason = "notfound";
    try {
        const hit = await neSearchSongId(item);
        if (!hit || !hit.id) {
            if (state) state.reason = "notfound";
            return null;
        }
        if (state) state.reason = undefined;
        return await neUrlById(hit.id, quality, neHitArtwork(hit), state, Number(item.duration) || 0);
    } catch (e) {
        if (state) state.reason = "error";
        return null;
    }
}

async function neComments(item, page) {
    try {
        if (!item) return null;
        // 换源后 App 会把「实际出声那条」的网易云 id 用 `netease:<id>` 前缀送进来：
        // 那就不用再按歌名搜一次（冷门曲/同名曲搜错就是评论串台）
        const direct = /^(?:netease|ne_song):(\d+)$/.exec(String((item && item.id) || ""))
            || (String((item && item.neId) || "") ? [null, String(item.neId)] : null);
        const id = (direct && direct[1]) || (await neSearchSongId(item))?.id;
        if (!id) return null;
        const limit = 20;
        const offset = ((page || 1) - 1) * limit;
        const data = await neHttp(
            `/api/v1/resource/comments/R_SO_4_${id}?limit=${limit}&offset=${offset}`,
        );
        const normal = (data && data.comments) || [];
        const hot = (data && data.hotComments) || [];
        const list = normal.length ? normal : hot;
        return {
            isEnd: list.length < limit,
            data: list
                .map(row => ({
                    id: String(row.commentId || ""),
                    nickName: (row.user && row.user.nickname) || "网易云用户",
                    avatar: (row.user && row.user.avatarUrl) || "",
                    comment: row.content || "",
                    like: Number(row.likedCount || 0),
                    createdAt: Number(row.time || 0),
                }))
                .filter(row => row.comment),
        };
    } catch (e) {
        return null;
    }
}

async function neMusicMVs(item, page) {
    const title = String((item && item.title) || "").trim();
    if (!title) return { isEnd: true, data: [] };
    const artist = String((item && item.artist) || "").split(/[、,，/]/)[0];
    const keyword = `${title} ${artist}`.trim();
    const limit = 20;
    try {
        const data = await neHttp(
            `/api/search/get?s=${encodeURIComponent(keyword)}&type=1004&limit=${limit}&offset=${
                ((page || 1) - 1) * limit
            }`,
        );
        const mvs = ((data && data.result && data.result.mvs) || [])
            .filter(row => {
                const t = neNorm(title);
                const mt = neNorm(row.name);
                return t && mt && (mt === t || mt.includes(t) || t.includes(mt));
            })
            .slice(0, 8)
            .map(row => ({
                id: `ne_mv:${row.id}`,
                source: "netease_mv",
                rawId: String(row.id),
                mvid: Number(row.id),
                title: row.name || title,
                artist:
                    row.artistName ||
                    ((row.artists && row.artists[0] && row.artists[0].name) || artist || ""),
                artwork: String(row.cover || "").replace(/^http:/, "https:"),
                duration: Number(row.duration || 0),
            }));
        return { isEnd: true, data: mvs };
    } catch (e) {
        return { isEnd: true, data: [] };
    }
}

async function neVideoUrl(videoItem, quality) {
    const raw = (videoItem && videoItem.raw) || videoItem || {};
    const mvid = Number(raw.mvid || (raw.video_id || "").toString().replace("ne_mv:", ""));
    if (!mvid) throw new Error("[夏风Pro] 缺少网易云 MV id");
    const data = await neHttp(`/api/mv/detail?id=${mvid}&idType=mv`);
    const brs = (data && data.data && data.data.brs) || [];
    const sorted = brs
        .filter(row => row && row.url)
        .sort((a, b) => Number(b.br || 0) - Number(a.br || 0));
    const preferHd = quality !== "low";
    const pick = preferHd ? sorted[0] : sorted[sorted.length - 1] || sorted[0];
    if (!pick) throw new Error("[夏风Pro] 该 MV 暂时无法播放（版权受限）");
    return {
        url: String(pick.url).replace(/^http:/, "https:"),
        headers: { "User-Agent": NE_UA, Referer: `${NE_BASE}/` },
    };
}

/** 歌手写真：网易云 1v1 大图（1200px）+ 头像 + 专辑封面墙，酷狗侧只有头像，故落网易云 */
async function neArtistImages(artistItem) {
    const list = [];
    const name = String((artistItem && (artistItem.title || artistItem.name)) || "").trim();
    const rawId = String((artistItem && artistItem.rawId) || "").trim();
    const push = row => {
        if (row && row.url) list.push(row);
    };
    try {
        let artistId = /^\d+$/.test(rawId) ? rawId : "";
        if (!artistId && name) {
            const data = await neHttp(
                `/api/search/get?s=${encodeURIComponent(name)}&type=100&limit=5&offset=0`,
            );
            const artists = (data && data.result && data.result.artists) || [];
            const hit = artists.find(row => neNorm(row.name) === neNorm(name)) || artists[0];
            artistId = hit ? hit.id : "";
        }
        if (artistId) {
            const detail = await neHttp(`/api/artist/${artistId}`);
            const artist = (detail && detail.artist) || {};
            const cover = String(artist.cover || artist.picUrl || "").replace(/^http:/, "https:");
            const img1v1 = String(artist.img1v1Url || "").replace(/^http:/, "https:");
            if (img1v1) {
                const big = img1v1.includes("?") ? img1v1 : `${img1v1}?param=1200y1200`;
                push({ id: `ne_artist_portrait:${artistId}`, url: big, thumbUrl: img1v1, kind: "portrait", title: name });
            }
            if (cover) push({ id: `ne_artist_avatar:${artistId}`, url: cover, thumbUrl: cover, kind: "avatar", title: name });
            const albums = await neHttp(`/api/artist/albums/${artistId}?limit=30&offset=0`);
            ((albums && albums.hotAlbums) || []).forEach(album => {
                const pic = String(album.picUrl || "").replace(/^http:/, "https:");
                if (pic) {
                    const big = pic.includes("?") ? pic : `${pic}?param=600y600`;
                    push({ id: `ne_album_${album.id}`, url: big, thumbUrl: pic, kind: "album", title: album.name || "" });
                }
            });
        }
    } catch (e) {
        /* 取不到就返回已有内容 */
    }
    const fallback =
        (artistItem && (artistItem.avatar || artistItem.artwork)) || "";
    if (fallback) push({ id: "local:avatar", url: fallback, thumbUrl: fallback, kind: "avatar", title: name });
    return { isEnd: true, data: list };
}

const NE_NEW_ALBUM_ID = "ne:newalbum";

async function neNewAlbums(page) {
    const currentPage = Math.max(1, Number(page) || 1);
    return memo(`albumnew:ne:${currentPage}`, TTL.album, () => loadNeNewAlbums(currentPage));
}

async function loadNeNewAlbums(currentPage) {
    const data = await neHttp("/api/album/new", {
        params: { area: "ALL", offset: (currentPage - 1) * 30, limit: 30 },
    });
    const albums = ((data && data.albums) || []).map(album => {
        const artist = (album.artists || [])[0] || album.artist || {};
        return {
            id: "netease_album:" + album.id,
            platform: "kugou-lite",
            source: "netease",
            rawId: String(album.id),
            title: album.name || "",
            artist: artist.name || "网易云音乐",
            artwork: String(album.picUrl || "").replace(/^http:/, "https:"),
            description: "新碟速递",
            worksNum: Number(album.size || 0),
        };
    });
    return {
        isEnd: albums.length < 30,
        musicList: albums,
        playlistItem: { title: "网易云新碟速递", artwork: "", worksNum: 0 },
    };
}

/* ------------------------------ 歌词 / 详情 ------------------------------ */

/* 网易云歌词：QQ/网易云曲目在 App 里没有酷狗 hash，老实现直接 return null，
 * 于是「网易云兜底能出声、歌词却显示暂无」——真机《1467》就是这样。
 * 这里统一先认前缀/neId，认不出按歌名+歌手搜一次，再取歌词。 */
async function neLyricById(id) {
    try {
        const data = await neHttp(`/api/song/lyric?id=${encodeURIComponent(id)}&lv=-1&tv=-1`);
        const main = (data && data.lrc && data.lrc.lyric) || "";
        if (main.trim()) return { rawLrc: main };
        const trans = (data && data.tlyric && data.tlyric.lyric) || "";
        if (trans.trim()) return { rawLrc: trans };
    } catch (e) {
        /* 落空 */
    }
    return null;
}

async function neLyricFallback(musicItem) {
    const raw = String((musicItem && musicItem.id) || "");
    const prefix = /^(?:netease|ne_song):(\d+)$/.exec(raw);
    const direct = prefix ? prefix[1] : String((musicItem && musicItem.neId) || "");
    if (direct) {
        const hit = await neLyricById(direct);
        if (hit) return hit;
    }
    const hit = await neSearchSongId(musicItem).catch(() => null);
    if (!hit || !hit.id) return null;
    return neLyricById(hit.id);
}

/**
 * 酷狗歌词候选是否就是这一首。
 *
 * 关键：lyrics.kugou.com 的候选里 song / singer **经常是反的**
 * （实测「过火 / 张信哲」返回 song=张信哲、singer=过火），
 * 3.4.2 只按 song==歌名 判，于是每条都判假、歌词永远为空。
 * 这里改成双向匹配：正着对得上、或者反着对得上都算；
 * 两个字段哪个缺，就只靠另一个 + 时长兜底。
 */
function kgLyricFitsSong(candidate, musicItem) {
    const c = candidate || {};
    const rawSong = neNorm(String(c.song || c.songname || c.title || ""));
    const rawSinger = neNorm(String(c.singer || ""));
    const title = neNorm(String(musicItem.title || ""));
    const artist = neNorm(String(musicItem.artist || ""));
    if (!rawSong || !title) return false;
    const loose = (a, b) => !!a && !!b && (a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0);
    const forward = loose(rawSong, title) && (!rawSinger || !artist || loose(rawSinger, artist));
    const backward = loose(rawSong, artist) && (!rawSinger || !title || loose(rawSinger, title));
    if (!forward && !backward) return false;
    const cd = Number(c.duration || 0);
    const td = Number(musicItem.duration || 0);
    if (cd > 0 && td > 0) {
        const a = cd > 3600 ? cd / 1000 : cd;
        const b = td > 3600 ? td / 1000 : td;
        if (Math.abs(a - b) > 8) return false;
    }
    return true;
}

/** 下载酷狗歌词：content 是 base64，走 decodeURIComponent 才能正确处理多字节 */
async function kgLyricDownload(id, accesskey, musicItemTitle) {
    const detail = await axios({
        url: "https://lyrics.kugou.com/download",
        method: "GET",
        params: { ver: 1, client: "pc", id, accesskey, fmt: "lrc", charset: "utf8" },
        timeout: 10_000,
    });
    const content = detail.data && detail.data.content;
    if (!content) return null;
    let text = CryptoJS.enc.Base64.parse(content).toString(CryptoJS.enc.Utf8);
    if (!text || !text.trim()) return null;
    // 用户上传的歌词里 [ti:] 常写成上传者的文件名（实测 [ti:4405mmo]），
    // 显示到歌词页会把歌名带错；这里只保留能对上歌名的 ti，其余剔掉
    const titleKey = neNorm(musicItemTitle);
    text = text
        .split(/\r?\n/)
        .filter(line => {
            const trimmed = line.trim();
            // 这两类元信息对歌词页没用，留着还会被当成怪标签显示
            if (/^\[(?:id|sign):/i.test(trimmed)) return false;
            const m = /^\[ti:(.*)\]$/.exec(trimmed);
            if (!m) return true;
            const ti = neNorm(m[1]);
            // 标题对得上就留着（正版词往往没错），对不上就删掉这行
            return !titleKey || !ti || ti === titleKey || ti.indexOf(titleKey) >= 0;
        })
        .join("\n");
    return { rawLrc: text.trim() };
}

/**
 * 酷狗匿名歌词（lyrics.kugou.com，不吃登录态）
 *
 * 以前 keyword 传空串、只靠 hash 过滤；hash 对不上时就取候选第一条，
 * 于是可能拿到别人的词。现在按「歌名 + 歌手」检索，并逐条核对标题/歌手/时长，
 * 一条都对不上就返回 null（没词就是没词，不拿别人的词来凑）。
 */
async function kgLyricAnonymous(musicItem) {
    try {
        const keyword = `${String(musicItem.title || "").trim()} ${String(musicItem.artist || "").trim()}`.trim();
        const search = await axios({
            url: "https://lyrics.kugou.com/search",
            method: "GET",
            params: {
                ver: 1,
                man: "yes",
                client: "pc",
                keyword,
                duration: Number(musicItem.duration || 0),
            },
            timeout: 10_000,
            validateStatus: () => true,
        });
        const list = (search.data && search.data.candidates) || [];
        const pick = list.find(c => kgLyricFitsSong(c, musicItem)) || null;
        if (!pick) return null;
        return await kgLyricDownload(pick.id, pick.accesskey, musicItem.title);
    } catch (e) {
        return null;
    }
}

/**
 * 歌词只从「这首歌实际是从哪儿播的」那个平台取。
 *
 * 用户口径：用酷狗播就在酷狗取词，用网易云播就用网易云的词；取不到就显示「暂无歌词」，
 * 绝不跨平台拿别的歌的词顶上（那是「唱的这首、显示那首」的直接来源）。
 */
async function getLyricUncached(musicItem) {
    const raw = String((musicItem && musicItem.id) || "");
    // 从「搜索歌词」候选来的：id 里已经带 lyricid + accesskey，直接下载，别再按歌名猜
    const lr = /^kg-lyric:(\d+):(.+)$/.exec(raw);
    if (lr) {
        return kgLyricDownload(lr[1], lr[2], String((musicItem && musicItem.title) || ""));
    }
    const vendor = vendorOf(musicItem);
    // 网易云：按 id 直取；id 不可用时在同一平台内按歌名+歌手严格找回
    if (vendor === "netease" || /^(?:netease|ne_song):/i.test(raw)) {
        return neLyricFallback(musicItem);
    }
    // QQ 不是播放源：它的歌不可能在响，给它配词只会配错
    if (vendor === "qq") {
        return null;
    }
    // 酷狗：有 hash 先走签名接口（登录态下最准），再走匿名歌名检索
    const hash = String(musicItem.rawId || "").toLowerCase();
    if (hash) {
        try {
            const data = await request("/v1/search/lyric", {
                params: { keyword: "duration=1", hash, album_audio_id: musicItem.albumAudioId || 0 },
                headers: { "x-router": "complexsearch.kugou.com" },
            });
            const candidates = (data.data && data.data.candidates) || [];
            const first = candidates.find(item => item.lyric) || {};
            const lyric = String(first.lyric || "").replace(/^.*\[id:\$\d+\]\s*/i, "");
            if (lyric.trim()) {
                return { rawLrc: lyric };
            }
        } catch {
            /* 落到匿名检索 */
        }
    }
    return kgLyricAnonymous(musicItem);
}

/**
 * 歌词失败记忆：同一首在 10 分钟内不再重复打接口（切歌来回最容易被这个拖慢），
 * 成功结果缓存 6 小时。缓存键带上 hash / 时长，避免同名不同版本串词。
 */
const KG_LYRIC_MISS_TTL = 10 * 60 * 1000;
const KG_LYRIC_HIT_TTL = 6 * 60 * 60 * 1000;
const kgLyricMemo = new Map();

function kgLyricMemoKey(item) {
    return [
        String((item && item.title) || ""),
        String((item && item.artist) || ""),
        String((item && item.duration) || 0),
        String((item && (item.rawId || item.hash)) || ""),
        String((item && item.id) || ""),
    ].join("|");
}

async function getLyric(musicItem) {
    const key = kgLyricMemoKey(musicItem);
    const hit = kgLyricMemo.get(key);
    if (hit && Date.now() - hit.at < (hit.value ? KG_LYRIC_HIT_TTL : KG_LYRIC_MISS_TTL)) {
        return hit.value;
    }
    const value = await getLyricUncached(musicItem).catch(() => null);
    kgLyricMemo.set(key, { at: Date.now(), value: value || null });
    // 防无限增长：超过 500 条就丢最旧的
    if (kgLyricMemo.size > 500) {
        const oldest = [...kgLyricMemo.entries()].sort((a, b) => a[1].at - b[1].at)[0];
        if (oldest) kgLyricMemo.delete(oldest[0]);
    }
    return value;
}

/** 关键词搜歌词：直接用酷狗歌词站的候选，选中后再下载 */
async function searchLyric(keyword, page = 1) {
    const kw = String(keyword || "").trim();
    if (!kw) return { isEnd: true, data: [] };
    const res = await axios({
        url: "https://lyrics.kugou.com/search",
        method: "GET",
        params: { ver: 1, man: "yes", client: "pc", keyword: kw },
        headers: { "User-Agent": UA, Referer: "https://www.kugou.com/" },
        timeout: 10_000,
    });
    let list = (res.data && res.data.candidates) || [];
    // 歌词站对「只有歌名」的关键词经常返回空（实测「成全」0 条、「成全 刘若英」有），
    // 空的时候拿歌名去搜歌，补上歌手再搜一次；最多补 4 首，别把接口打爆。
    if (!list.length && !/\s/.test(kw)) {
        try {
            const found = await searchSong(kw, 1, 4);
            const extra = [];
            for (const song of found.data.slice(0, 4)) {
                if (!song.title || !song.artist) continue;
                const q = `${song.title} ${song.artist}`;
                const r2 = await axios({
                    url: "https://lyrics.kugou.com/search",
                    method: "GET",
                    params: { ver: 1, man: "yes", client: "pc", keyword: q },
                    headers: { "User-Agent": UA, Referer: "https://www.kugou.com/" },
                    timeout: 8_000,
                });
                const c2 = (r2.data && r2.data.candidates) || [];
                const best = c2[0];
                if (best) {
                    extra.push({
                        id: best.id,
                        accesskey: best.accesskey,
                        song: best.song || song.title,
                        singer: best.singer || song.artist,
                        album: best.album || song.album || "",
                        duration: Number(best.duration) || song.duration || 0,
                    });
                }
            }
            list = extra;
        } catch {
            /* 补搜失败就维持空结果 */
        }
        // 补搜命中同一首只留一条
        const seen = new Set();
        list = list.filter(c => {
            const key = `${c.id}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    }
    return {
        isEnd: true,
        data: list.map(c => ({
            // accesskey 必须塞进 id：App 选中候选后只拿这个对象去 getLyric，
            // 没有 accesskey 就下载不了，等于「搜得到词、点了没反应」
            id: `kg-lyric:${c.id}:${c.accesskey || ""}`,
            platform: "kugou-lite",
            source: "kugou",
            rawId: String(c.id),
            accesskey: c.accesskey,
            title: c.song || "",
            artist: c.singer || "",
            album: c.album || "",
            artwork: "",
            duration: Number(c.duration) || 0,
        })),
    };
}

/** 选中候选后取词（候选来自 searchLyric，带 accesskey） */
async function getLyricById(candidate) {
    const id = String((candidate && (candidate.rawId || candidate.id)) || "")
        .replace(/^kg-lyric:/, "");
    const accesskey = String((candidate && candidate.accesskey) || "");
    if (!id || !accesskey) return null;
    return kgLyricDownload(id, accesskey, String((candidate && candidate.title) || ""));
}

/** 导出：插件拿不到直链，m3u 只写元信息，真正的清单用 txt/json */
async function exportPlaylist(list, format = "txt") {
    const items = Array.isArray(list) ? list : [];
    const fmt = String(format || "txt").toLowerCase();
    const name = `夏风Pro歌单-${new Date().toISOString().slice(0, 10)}`;
    if (!items.length) return { name, format: fmt, content: "" };
    if (fmt === "json") {
        return {
            name,
            format: "json",
            mime: "application/json",
            content: JSON.stringify(
                items.map(it => ({
                    platform: it.platform || "kugou-lite",
                    source: it.source || "",
                    id: it.id,
                    title: it.title || "",
                    artist: it.artist || "",
                    album: it.album || "",
                    duration: Number(it.duration) || 0,
                })),
                null,
                2
            ),
        };
    }
    if (fmt === "m3u") {
        const lines = ["#EXTM3U"];
        items.forEach(it => {
            const sec = Math.max(0, Math.round(Number(it.duration) || 0));
            lines.push(`#EXTINF:${sec},${it.title || ""} - ${it.artist || ""}`);
            lines.push(`# 无直链：${it.source || it.platform || "kugou"} / ${it.id || ""}`);
        });
        return { name, format: "m3u", mime: "audio/x-mpegurl", content: lines.join("\n") };
    }
    return {
        name,
        format: "txt",
        mime: "text/plain",
        content: items.map(it => `${it.title || ""}${it.artist ? ` - ${it.artist}` : ""}`).join("\n"),
    };
}

/**
 * 按 hash 补全单曲元信息（网页版 play/getdata，匿名可用）。
 * 用途：分享链导入只拿到 hash，没有歌名/歌手就没法显示、也没法匹配歌词。
 */
async function kugouSongByHash(hash) {
    const h = String(hash || "").trim();
    if (!h) return null;
    try {
        // 这个接口匿名可用（网页版 play/getdata 现在要带签名，会回 err_code 30020）
        const res = await axios({
            url: "https://m.kugou.com/app/i/getSongInfo.php",
            method: "GET",
            params: { cmd: "playInfo", hash: h },
            headers: {
                "User-Agent": UA,
                Referer: "https://m.kugou.com/",
            },
            timeout: 10_000,
            validateStatus: () => true,
        });
        const d = (res.data && typeof res.data === "object" && res.data) || {};
        if (!d.songName && !d.fileName) return null;
        const extra = (d.extra && typeof d.extra === "object" && d.extra) || {};
        const ms = Number(extra["128timelength"] || extra["320timelength"] || 0);
        return {
            id: `kugou:${d.audio_id || d.album_audio_id || h}`,
            platform: "kugou-lite",
            source: "kugou",
            rawId: String(d.hash || h),
            albumAudioId: d.album_audio_id || 0,
            title: String(d.songName || (d.fileName || "").replace(/^.*?\s+-\s+/, "")).trim(),
            artist: String(d.singerName || d.author_name || "").trim(),
            album: "",
            artwork: artworkOf(d.album_img || d.imgUrl || "", ""),
            duration: ms ? Math.round(ms / 1000) : 0,
        };
    } catch (e) {
        return null;
    }
}

async function getMusicInfo(musicItem) {
    // 只有 hash、没有标题时补一次（导入/歌词绑定都要用到标题）
    if (musicItem && !musicItem.title && (musicItem.rawId || musicItem.hash)) {
        const full = await kugouSongByHash(musicItem.rawId || musicItem.hash);
        if (full) return full;
    }
    return musicItem;
}


/* ================= 多平台发现：排行榜 / 新碟 / 推荐歌单（只听不放） =================
 * 口径：这三个板块的数据可以从酷狗 / 网易云 / QQ 三家取，按平台分组给用户切换；
 *       播放仍然只走酷狗概念版 → 网易云兜底。
 */

const QQ_UA =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

async function qqJson(url, params) {
    const res = await axios({
        url,
        method: "GET",
        params,
        timeout: T.normal,
        headers: {
            "User-Agent": QQ_UA,
            Referer: "https://y.qq.com/",
            Origin: "https://y.qq.com",
        },
        validateStatus: () => true,
    });
    return res.data;
}

function qqCover(albumMid) {
    if (!albumMid) return "";
    // T002R300x300M000 + mid 才是可用地址：少一个 0 会整片 404，
    // 真机上「QQ音乐新碟」六张卡全是灰占位就是这个原因
    return `https://y.qq.com/music/photo_new/T002R300x300M000${albumMid}.jpg`;
}

/** QQ 榜单里没有歌曲列表的那几张（MV 榜）：只用于展示，不给「点进去听」的预期 */
function isUnsupportedQqRank(top) {
    const id = String((top && top.topId) || "");
    const title = String((top && top.title) || "");
    return id === "201" || /mv/i.test(title);
}

async function qqRankList() {
    const payload = {
        comm: { ct: 24, cv: 0 },
        req_1: {
            module: "musicToplist.ToplistInfoServer",
            method: "GetAll",
            param: { offset: 0, num: 30, period: "" },
        },
    };
    const data = await qqJson("https://u.y.qq.com/cgi-bin/musicu.fcg", {
        data: JSON.stringify(payload),
        format: "json",
    });
    const groups = (data && data.req_1 && data.req_1.data && data.req_1.data.group) || [];
    const rows = [];
    groups.forEach(group => {
        (group.toplist || []).forEach(top => {
            rows.push({
                id: `qq_rank:${top.topId}`,
                platform: "qq",
                source: "qq",
                rawId: String(top.topId),
                title: top.title || "QQ 榜单",
                artist: group.groupName || "QQ音乐",
                artwork: String(top.frontPicUrl || top.headPicUrl || "").replace(/^http:/, "https:"),
                // MV 榜（topId=201）的歌单接口给不出歌曲列表，别声明 20 首再返回空，
                // 那会被上层当成「插件出错」反复重试；这里直接标成不支持
                worksNum: isUnsupportedQqRank(top) ? 0 : Number(top.totalNum || 0),
                description: isUnsupportedQqRank(top)
                    ? "MV 榜暂不支持（QQ 只提供 MV 数据）"
                    : top.updateType === 1
                      ? "每日更新"
                      : "",
            });
        });
    });
    return rows;
}

async function qqRankDetail(item, page) {
    const topId = String((item && (item.rawId || item.id)) || "").replace("qq_rank:", "");
    const currentPage = Math.max(1, Number(page) || 1);
    return memo(`qqrank:${topId}:${currentPage}`, TTL.playlist, () => loadQqRankDetail(item, topId, currentPage));
}

async function loadQqRankDetail(item, topId, currentPage) {
    const songNum = 30;
    const data = await qqJson(
        "https://c.y.qq.com/v8/fcg-bin/fcg_v8_toplist_cp.fcg",
        {
            topid: topId,
            format: "json",
            page: currentPage,
            type: "top",
            song_begin: (currentPage - 1) * songNum,
            song_num: songNum,
        },
    );
    const rows = (data && data.songlist) || [];
    const list = rows
        .map(row => {
            const d = row.data || {};
            const artist = (d.singer || []).map(a => a.name).join("、");
            if (!d.songmid) return null;
            return {
                id: `qq_song:${d.songmid}`,
                platform: "qq",
                source: "qq",
                rawId: String(d.songmid),
                title: d.songname || "",
                artist,
                artwork: qqCover(d.albummid),
                album: d.albumname || "",
                duration: Number(d.interval || 0) * 1000,
            };
        })
        .filter(Boolean);
    return {
        isEnd: list.length < songNum,
        musicList: list,
        playlistItem: {
            title: (item && item.title) || "QQ 榜单",
            artwork: (item && item.artwork) || "",
            worksNum: (item && item.worksNum) || 0,
        },
    };
}

async function neRankList() {
    const data = await neHttp("/api/toplist");
    const rows = ((data && data.list) || []).slice(0, 30).map(row => ({
        id: `ne_rank:${row.id}`,
        platform: "netease",
        source: "netease",
        rawId: String(row.id),
        title: row.name || "网易云榜单",
        artist: "网易云音乐",
        artwork: String(row.coverImgUrl || "").replace(/^http:/, "https:"),
        worksNum: Number(row.trackCount || 0),
        description: row.updateFrequency || "",
    }));
    return rows;
}

async function neRankDetail(item, page) {
    const id = String((item && (item.rawId || item.id)) || "").replace("ne_rank:", "");
    const currentPage = Math.max(1, Number(page) || 1);
    return memo(`nerank:${id}:${currentPage}`, TTL.playlist, () => loadNeRankDetail(item, id, currentPage));
}

async function loadNeRankDetail(item, id, currentPage) {
    const limit = 50;
    const data = await neHttp(`/api/playlist/detail?id=${id}`);
    const tracks = (((data || {}).result || {}).tracks) || [];
    const start = (currentPage - 1) * limit;
    const slice = tracks.slice(start, start + limit);
    const list = slice.map(row => {
        const artist = (row.ar || row.artists || []).map(a => a.name).join("、");
        const album = row.al || row.album || {};
        return {
            id: `ne_song:${row.id}`,
            platform: "netease",
            source: "netease",
            rawId: "",
            neId: String(row.id),
            title: row.name || "",
            artist,
            album: album.name || "",
            artwork: String(album.picUrl || album.picUrl || "").replace(/^http:/, "https:"),
            duration: Number(row.dt || row.duration || 0),
        };
    });
    const total = Number(tracks.length || 0);
    return {
        isEnd: start + slice.length >= total,
        musicList: list,
        playlistItem: {
            title: (item && item.title) || "网易云榜单",
            artwork: (item && item.artwork) || "",
            worksNum: total || (item && item.worksNum) || 0,
        },
    };
}

async function qqNewAlbums(page) {
    const currentPage = Math.max(1, Number(page) || 1);
    return memo(`albumnew:qq:${currentPage}`, TTL.album, () => loadQqNewAlbums());
}

async function loadQqNewAlbums() {
    const payload = {
        comm: { ct: 24, cv: 0 },
        req_1: {
            module: "newalbum.NewAlbumServer",
            method: "get_new_album_info",
            param: { area: 1, num: 30 },
        },
    };
    const data = await qqJson("https://u.y.qq.com/cgi-bin/musicu.fcg", {
        data: JSON.stringify(payload),
        format: "json",
    });
    const albums = (data && data.req_1 && data.req_1.data && data.req_1.data.albums) || [];
    const list = albums.map(album => ({
        id: `qq_album:${album.mid || album.id}`,
        platform: "qq",
        source: "qq",
        rawId: String(album.mid || album.id),
        albumId: String(album.id || ""),
        title: album.name || "",
        artist: (album.singers || []).map(a => a.name).join("、") || "QQ音乐",
        artwork: qqCover(album.mid),
        description: "QQ音乐新碟",
        worksNum: 0,
    }));
    return {
        isEnd: list.length < 30,
        musicList: list.map(album => ({
            id: album.id,
            platform: album.platform,
            source: album.source,
            rawId: album.rawId,
            title: album.title,
            artist: album.artist,
            artwork: album.artwork,
        })),
        playlistItem: { title: "QQ音乐新碟", artwork: "", worksNum: 0 },
    };
}

const QQ_SHEET_TAG_ID = "qq:recommend";

async function qqRecommendSheets(tag, page) {
    const currentPage = Math.max(1, Number(page) || 1);
    const data = await qqJson(
        "https://c.y.qq.com/splcloud/fcgi-bin/fcg_get_diss_by_tag.fcg",
        {
            categoryId: 10000000,
            sortId: 5,
            sum: 30,
            page: currentPage,
            sin: (currentPage - 1) * 30,
            ein: currentPage * 30 - 1,
            picmid: 1,
            rnd: Math.random(),
            g_tk: 5381,
            inCharset: "utf8",
            outCharset: "utf-8",
            loginUin: 0,
            hostUin: 0,
            platform: "yqq",
            needNewCode: 0,
            format: "json",
        },
    );
    const rows = (data && data.data && data.data.list) || [];
    return {
        isEnd: rows.length < 30,
        data: rows.map(row => ({
            id: `qq_sheet:${row.dissid}`,
            platform: "qq",
            source: "qq",
            rawId: String(row.dissid),
            title: row.dissname || "QQ 歌单",
            artist: (row.creator && row.creator.name) || "QQ音乐",
            artwork: String(row.imgurl || "").replace(/^http:/, "https:"),
            worksNum: Number(row.song_cnt || 0),
            description: `${Number(row.listen_num || 0)} 次播放`,
        })),
    };
}

const NE_SHEET_TAGS = [
    ["华语", "华语流行"],
    ["流行", "流行"],
    ["摇滚", "摇滚"],
    ["民谣", "民谣"],
    ["电子", "电子"],
    ["说唱", "说唱"],
    ["古风", "古风"],
    ["轻音乐", "轻音乐"],
];

async function neRecommendSheets(tag, page) {
    const cat = String((tag && tag.title) || "华语");
    const currentPage = Math.max(1, Number(page) || 1);
    const data = await neHttp("/api/playlist/list", {
        params: { cat, limit: 30, offset: (currentPage - 1) * 30 },
    });
    const rows = (data && data.playlists) || [];
    return {
        isEnd: rows.length < 30,
        data: rows.map(row => ({
            id: `ne_sheet:${row.id}`,
            platform: "netease",
            source: "netease",
            rawId: String(row.id),
            title: row.name || "网易云歌单",
            artist: (row.creator && row.creator.nickname) || "网易云音乐",
            artwork: String(row.coverImgUrl || row.picUrl || "").replace(/^http:/, "https:"),
            worksNum: Number(row.trackCount || 0),
            description: `${Number(row.playCount || 0)} 次播放`,
        })),
    };
}

/* ------------------------------ 排行榜 ------------------------------ */

async function kugouTopLists() {
    const data = await request("/ocean/v6/rank/list", {
        params: { plat: 2, withsong: 1, parentid: 0 },
    });
    const groups = [];
    const push = (title, list) => {
        if (!list || !list.length) {
            return;
        }
        groups.push({
            title,
            data: list.map(row => ({
                id: `kugou-lite-rank:${row.rankid || row.rank_id}`,
                source: "kugou-lite",
                title: row.rankname || row.name || "酷狗榜单",
                artist: "",
                artwork: artworkOf(row.imgurl || row.image || row.img || row.banner_9 || ""),
                worksNum: row.songcount || 0,
                rawId: String(row.rankid || row.rank_id || ""),
            })),
        });
    };
    ((data.data && data.data.list) || []).forEach(group => {
        push(group.rankname || group.name || "榜单", group.list || group.ranks);
    });
    if (!groups.length) {
        push("榜单", (data.data && data.data.info) || []);
    }
    return groups;
}


/** 排行榜：三平台分组（酷狗 / 网易云 / QQ），页面按分组名出切换标签 */
async function getTopLists() {
    // 三家并行、各自失败互不影响：谁返回快谁先上，慢的不会拖住整页
    const [kg, ne, qq] = await Promise.all([
        settle("kugou tops", () => memo("tops:kugou", TTL.rank, kugouTopLists)),
        settle("netease tops", () => memo("tops:netease", TTL.rank, neRankList)),
        settle("qq tops", () => memo("tops:qq", TTL.rank, qqRankList)),
    ]);

    const groups = [];
    if (kg && kg.length) {
        const flat = [];
        kg.forEach(group => {
            (group.data || []).forEach(row => {
                flat.push({
                    ...row,
                    platform: "kugou",
                    source: "kugou",
                    artist: group.title || "酷狗概念版",
                });
            });
        });
        if (flat.length) groups.push({ title: "酷狗概念版", data: flat });
    }
    if (ne && ne.length) groups.push({ title: "网易云音乐", data: ne });
    if (qq && qq.length) groups.push({ title: "QQ音乐", data: qq });

    // 新碟分组直接给真实专辑卡片（默认网易云），首页可以直接铺封面；
    // QQ 新碟走「按平台取新碟」的 getPlaylistInfo，不再作为两个大分类卡片外露。
    const albums = await settle("new albums", () =>
        memo("albumnew:home", TTL.album, () => neNewAlbums(1)),
    );
    if (albums && albums.musicList && albums.musicList.length) {
        groups.push({ title: "新碟速递", data: albums.musicList });
    }
    return groups;
}

/** 榜单详情：按卡片所属平台路由；新碟也按平台走 */
async function getTopListDetail(topListItem, page) {
    const item = topListItem || {};
    const rid = String(item.rawId || item.id || "");
    const idStr = String(item.id || "");
    const vendor = vendorOf(item);
    // 新碟卡片有两种 id：分组入口（`*_newalbum:*`）与真实专辑卡（`netease_album:<id>` / `qq_album:<id>`）。
    // 后者以前会掉进榜单详情分支，拿专辑 id 去请求榜单接口 → 返回空列表（真机上就是「新碟页什么都没有」／QQ 侧报 invalid param）。
    if (
        rid.includes("newalbum") ||
        idStr.includes("newalbum") ||
        idStr.includes("_album:")
    ) {
        return vendor === "qq" ? await qqNewAlbums(page) : await neNewAlbums(page);
    }
    if (vendor === "qq") {
        return await qqRankDetail(item, page);
    }
    if (vendor === "netease") {
        return await neRankDetail(item, page);
    }
    return await kugouTopListDetail(item, page);
}

async function kugouTopListDetail(topListItem, page) {
    const data = await request("/openapi/kmr/v2/rank/audio", {
        method: "POST",
        params: { "kg-tid": "369" },
        data: {
            show_portrait_mv: 1,
            show_type_total: 1,
            filter_original_remarks: 1,
            area_code: 1,
            pagesize: 30,
            rank_cid: 0,
            type: 1,
            page: page || 1,
            rank_id: topListItem.rawId,
        },
        headers: { "kg-tid": "369" },
    });
    // /openapi/kmr/v2/rank/audio 的真实返回是 data.songlist
    const rows =
        (data.data &&
            (data.data.songlist ||
                data.data.info ||
                data.data.list ||
                data.data.audios)) ||
        [];
    return {
        isEnd: rows.length < 30,
        musicList: rows.map(row => toMusic(row.audio || row)).filter(item => item.rawId),
    };
}

/* ------------------------------ 歌单 ------------------------------ */

async function kugouPlaylistInfo(playlist, page) {
    const gcid = playlist.rawId || playlist.globalCollectionId || playlist.specialId;
    if (!gcid) {
        return null;
    }
    const pagesize = 30;
    const beginIdx = ((page || 1) - 1) * pagesize;
    const data = await request("/pubsongs/v2/get_other_list_file_nofilt", {
        params: {
            area_code: 1,
            begin_idx: beginIdx,
            plat: 1,
            type: 1,
            mode: 1,
            personal_switch: 1,
            extend_fields: "abtags,hot_cmt,popularization",
            pagesize,
            global_collection_id: String(gcid),
        },
    });
    const body = data.data || {};
    const info = body.list_info || {};
    const songs = body.songs || body.files || [];
    const musicList = songs.map(row => toMusic(row)).filter(item => item.rawId);
    return {
        isEnd: musicList.length < pagesize,
        musicList,
        playlistItem: {
            title: info.specialname || info.name || playlist.title,
            artwork: artworkOf(
                info.pic || info.imgurl || playlist.artwork,
                "",
            ),
            worksNum: body.count || info.songcount || playlist.worksNum,
        },
    };
}

async function kugouAlbumInfo(albumItem, page) {
    const data = await request("/v1/album_audio/lite", {
        method: "POST",
        data: {
            album_id: albumItem.rawId,
            is_buy: "",
            page: page || 1,
            pagesize: 30,
        },
        headers: { "x-router": "openapi.kugou.com", "kg-tid": "255" },
    });
    const rows =
        (data.data && (data.data.songs || data.data.list || data.data.info)) ||
        [];
    return {
        isEnd: rows.length < 30,
        musicList: rows.map(row => toMusic(row)).filter(item => item.rawId),
        albumItem: {
            title: albumItem.title,
            artwork: albumItem.artwork,
        },
    };
}


/* --------- 歌单 / 专辑详情：按卡片所属平台路由（榜单、新碟、三平台歌单都走这里） --------- */

async function nePlaylistInfo(playlist, page) {
    const id = String((playlist && (playlist.rawId || playlist.id)) || "").replace(/^ne_sheet:/, "");
    const currentPage = Math.max(1, Number(page) || 1);
    const limit = 30;
    const data = await neHttp(`/api/playlist/detail?id=${id}`);
    const result = ((data || {}).result) || {};
    const tracks = result.tracks || [];
    const start = (currentPage - 1) * limit;
    const slice = tracks.slice(start, start + limit);
    return {
        isEnd: start + slice.length >= tracks.length,
        musicList: slice.map(row => ({
            id: `ne_song:${row.id}`,
            platform: "netease",
            source: "netease",
            rawId: "",
            neId: String(row.id),
            title: row.name || "",
            artist: (row.ar || row.artists || []).map(a => a.name).join("、"),
            album: (row.al || row.album || {}).name || "",
            artwork: String(((row.al || row.album || {}).picUrl) || "").replace(/^http:/, "https:"),
            duration: Number(row.dt || row.duration || 0),
        })),
        playlistItem: {
            title: (playlist && playlist.title) || result.name || "网易云歌单",
            artwork: (playlist && playlist.artwork) || String(result.coverImgUrl || "").replace(/^http:/, "https:"),
            worksNum: Number(result.trackCount || tracks.length || 0),
        },
    };
}

async function qqRankLikeSongs(topId, page) {
    const r = await qqRankDetail({ rawId: topId, id: topId }, page);
    return r.musicList || [];
}

async function qqPlaylistInfo(playlist, page) {
    const id = String((playlist && (playlist.rawId || playlist.id)) || "").replace(/^qq_sheet:/, "");
    const currentPage = Math.max(1, Number(page) || 1);
    const payload = {
        comm: { ct: 24, cv: 0 },
        req_1: {
            module: "musicPlayList.PlayListInfoServer",
            method: "GetPlayListInfo",
            param: {
                disstid: Number(id),
                num: 30,
                begin: (currentPage - 1) * 30,
                song_begin: (currentPage - 1) * 30,
                song_num: 30,
            },
        },
    };
    const data = await qqJson("https://u.y.qq.com/cgi-bin/musicu.fcg", {
        data: JSON.stringify(payload),
        format: "json",
    });
    const body = (data && data.req_1 && data.req_1.data) || {};
    const songs = body.songlist || body.song || [];
    return {
        isEnd: songs.length < 30,
        musicList: songs
            .map(row => {
                const d = row.data || row;
                if (!d.songmid) return null;
                return {
                    id: `qq_song:${d.songmid}`,
                    platform: "qq",
                    source: "qq",
                    rawId: String(d.songmid),
                    title: d.songname || "",
                    artist: (d.singer || []).map(a => a.name).join("、"),
                    artwork: qqCover((d.album || {}).mid || d.albummid),
                    duration: Number(d.interval || 0) * 1000,
                };
            })
            .filter(Boolean),
        playlistItem: {
            title: (playlist && playlist.title) || body.dissname || "QQ 歌单",
            artwork: (playlist && playlist.artwork) || "",
            worksNum: Number(body.total_song_num || body.songnum || 0),
        },
    };
}

function routeOf(item) {
    const rid = String((item && (item.rawId || item.id)) || "");
    const pf = String((item && (item.platform || item.source)) || "");
    return { rid, pf };
}

/**
 * 判断条目真正来自哪一家（kugou / netease / qq）。
 *
 * 注意：App 的 normalizer 会把每条的 `platform` 统一盖成插件标识（kugou-lite），
 * 所以 platform 在这里**不能用来判断来源**，只能认 id 前缀和 source。
 * 只按 platform 路由会导致 QQ/网易云榜单、歌单全部被当成酷狗请求（结果空列表）。
 */
function vendorOf(item) {
    const sid = String((item && (item.id || "")) || "");
    const rid = String((item && (item.rawId || "")) || "");
    const src = String((item && (item.source || "")) || "");
    const probe = `${sid}|${rid}|${src}`;
    if (/qq|QQ/.test(probe) || /^qq/.test(rid)) return "qq";
    if (/ne_|netease|ne:/i.test(probe) || /^ne:/.test(rid)) return "netease";
    return "kugou";
}

/** 统一入口：按 id 前缀 / platform 决定去哪家取详情，酷狗默认 */
async function getPlaylistInfo(playlist, page) {
    const { rid } = routeOf(playlist);
    const vendor = vendorOf(playlist);
    if (rid.includes("newalbum") || String(playlist.id || "").includes("newalbum")) {
        const r = vendor === "qq" ? await qqNewAlbums(page) : await neNewAlbums(page);
        return { ...r, playlistItem: r.playlistItem || { title: playlist.title, artwork: playlist.artwork } };
    }
    if (vendor === "qq") {
        return await qqPlaylistInfo(playlist, page);
    }
    if (vendor === "netease") {
        return await nePlaylistInfo(playlist, page);
    }
    return await kugouPlaylistInfo(playlist, page);
}

async function neAlbumInfo(albumItem, page) {
    const id = String((albumItem && (albumItem.rawId || albumItem.id)) || "").replace(/^netease_album:/, "");
    const data = await neHttp(`/api/v1/album/${id}`);
    const songs = (data && data.songs) || [];
    return {
        isEnd: true,
        musicList: songs.map(row => ({
            id: `ne_song:${row.id}`,
            platform: "netease",
            source: "netease",
            rawId: "",
            neId: String(row.id),
            title: row.name || "",
            artist: (row.ar || []).map(a => a.name).join("、"),
            artwork: String(((row.al || {}).picUrl) || "").replace(/^http:/, "https:"),
            duration: Number(row.dt || 0),
        })),
        albumItem: { title: (albumItem && albumItem.title) || "", artwork: (albumItem && albumItem.artwork) || "" },
    };
}

async function qqAlbumInfo(albumItem, page) {
    const mid = String((albumItem && (albumItem.rawId || albumItem.id)) || "").replace(/^qq_album:/, "");
    const data = await qqJson("https://c.y.qq.com/v8/fcg-bin/fcg_v8_album_info_cp.fcg", {
        albummid: mid,
        format: "json",
        inCharset: "utf8",
        outCharset: "utf-8",
    });
    const body = (data && data.data) || {};
    const songs = body.list || [];
    return {
        isEnd: true,
        musicList: songs
            .map(row => {
                const d = row.songinfo || row;
                const smid = d.mid || d.songmid || d.song_mid;
                if (!smid) return null;
                return {
                    id: `qq_song:${smid}`,
                    platform: "qq",
                    source: "qq",
                    rawId: String(smid),
                    title: d.name || d.songname || "",
                    artist: (d.singer || []).map(a => a.name).join("、"),
                    artwork: qqCover(mid),
                };
            })
            .filter(Boolean),
        albumItem: { title: body.albumName || (albumItem && albumItem.title) || "", artwork: (albumItem && albumItem.artwork) || "" },
    };
}

async function getAlbumInfo(albumItem, page) {
    const { rid, pf } = routeOf(albumItem);
    // 专辑卡片的 platform 是插件标识（kugou-lite），真正的来源在 source 上，
    // 只看 platform 会把所有专辑都当成酷狗专辑（结果就是空列表）。
    const src = String((albumItem && (albumItem.source || "")) || "");
    const itemId = String((albumItem && (albumItem.id || "")) || "");
    // 兜底：老版本卡片仍然是「新碟速递」入口本身（ne:newalbum / qq:newalbum），
    // 这里直接把整张新碟列表当结果返回，避免进详情就报错。
    if (/^(ne|qq):newalbum$/.test(rid.replace(/^ne_rank:/, ""))) {
        const res = rid.startsWith("ne")
            ? await neNewAlbums(page)
            : await qqNewAlbums(page);
        return {
            isEnd: true,
            musicList: res.musicList || [],
            albumItem: { title: "新碟速递", artwork: "" },
        };
    }
    if (rid.startsWith("netease_album:") || itemId.startsWith("netease_album:") || src === "netease" || src === "netease_album" || pf === "netease") {
        return await neAlbumInfo(albumItem, page);
    }
    if (rid.startsWith("qq_album:") || itemId.startsWith("qq_album:") || src === "qq" || pf === "qq") {
        return await qqAlbumInfo(albumItem, page);
    }
    return await kugouAlbumInfo(albumItem, page);
}

/* ------------------------------ 曲风 / 推荐歌单 ------------------------------ */

async function kugouRecommendTags() {
    const data = await request("/pubsongs/v1/get_tags_by_type", {
        method: "POST",
        data: { tag_type: "collection", tag_id: 0, source: 3 },
    });
    const roots = Array.isArray(data.data)
        ? data.data
        : (data.data && (data.data.list || data.data.info)) || [];
    const tags = roots.flatMap(root =>
        Array.isArray(root.son) && root.son.length ? root.son : [root],
    );
    return tags.map(tag => ({
        id: `kugou-lite-tag:${tag.tag_id || tag.id}`,
        title: tag.tag_name || tag.name || "歌单",
        rawId: String(tag.tag_id || tag.id || ""),
    }));
}

/** 推荐歌单分类：三家各一组标签，切平台就是在切数据源 */
async function getRecommendPlaylistTags() {
    let kugouTags = [];
    try {
        kugouTags = await kugouRecommendTags();
    } catch (e) {
        kugouTags = [];
    }
    return {
        pinned: [],
        data: [
            kugouTags.length
                ? { title: "酷狗概念版", data: kugouTags }
                : null,
            {
                title: "网易云音乐",
                data: NE_SHEET_TAGS.map(([cat, title]) => ({
                    id: `ne_sheet_tag:${cat}`,
                    title,
                    rawId: cat,
                })),
            },
            // QQ 推荐歌单详情接口不登录会返回 privacy error（拿不到曲目），
            // 与其放一个点进去必空的入口，不如不展示；QQ 的榜单和新碟仍然可用。
        ].filter(Boolean),
    };
}

async function getRecommendPlaylistsByTag(tag, page) {
    const tid = String((tag && (tag.id || tag.rawId)) || "");
    if (tid.startsWith("ne_sheet_tag:")) {
        return await neRecommendSheets(tag, page);
    }
    if (tid.startsWith("qq:")) {
        return await qqRecommendSheets(tag, page);
    }
    const cookie = userCookie();
    const clienttime = String(Math.floor(Date.now() / 1000));
    // /v2/special_recommend 是概念版「推荐歌单」的正主，匿名也能出内容；
    // 标签只作为分类提示，翻页靠 page。
    const body = {
        appid: APPID,
        mid: cookie.mid || DEVICE.mid,
        clientver: CLIENTVER,
        platform: "android",
        clienttime,
        userid: Number(cookie.userid || 0),
        module_id: 1,
        page: page || 1,
        pagesize: 30,
        key: md5(`${APPID}${SALT}${CLIENTVER}${clienttime}`),
        special_recommend: {
            withtag: 1,
            withsong: 1,
            sort: 1,
            ugc: 1,
            is_selected: 0,
            withrecommend: 1,
            area_code: 1,
            categoryid: Number(tag && tag.rawId) || 0,
        },
        req_multi: 1,
        retrun_min: 5,
        return_special_falg: 1,
    };
    const data = await request("/v2/special_recommend", {
        method: "POST",
        data: body,
        headers: { "x-router": "specialrec.service.kugou.com" },
    });
    const rows = (data.data && data.data.special_list) || [];
    return {
        isEnd: rows.length < 30,
        data: rows.map(toSheet),
    };
}

/* ------------------------------ 评论 ------------------------------ */

/** 评论区跟着播放源走：网易云源放歌就看网易云评论，酷狗源放歌看酷狗评论，取不到再互相兜底 */
async function getMusicComments(musicItem, page) {
    const { pf } = routeOf(musicItem);
    // QQ 曲目同理：酷狗评论接口要的是酷狗 mixsongid，拿 QQ 的 songmid 去查只会报错，
    // 直接按歌名+歌手走网易云评论（换源后出声的就是它，评论也该跟着它）
    const preferNetease =
        vendorOf(musicItem) === "netease" ||
        vendorOf(musicItem) === "qq" ||
        !!(musicItem && musicItem.neId);
    if (preferNetease) {
        const ne = await neComments(musicItem, page);
        if (ne) {
            return ne;
        }
    }
    try {
        const kg = await kugouComments(musicItem, page);
        if (kg && kg.data && kg.data.length) {
            return kg;
        }
        const ne = await neComments(musicItem, page);
        if (ne && ne.data && ne.data.length) {
            return ne;
        }
        return kg;
    } catch (error) {
        const ne = await neComments(musicItem, page);
        if (ne && ne.data && ne.data.length) {
            return ne;
        }
        if (preferNetease && ne) {
            return ne;
        }
        throw error;
    }
}


let LAST_COMMENT_ERROR = "";

function getCommentDebug() {
    return LAST_COMMENT_ERROR || "评论接口没有返回数据（原因未记录）";
}

async function kugouComments(musicItem, page) {
    const mixsongid =
        musicItem.mixsongid || musicItem.albumAudioId || musicItem.rawId || "";
    if (!mixsongid) {
        throw new Error("这首曲目没有 mixsongid，无法请求评论");
    }
    const cookie = userCookie();
    const params = {
        ver: 6,
        mixsongid,
        need_show_image: 1,
        p: page || 1,
        pagesize: 30,
        show_classify: 1,
        show_hotword_list: 1,
        extdata: "0",
        code: "fc4be23b4e972707f36b8a828a93ba8a",
        token: cookie.token || "",
        userid: Number(cookie.userid || 0),
    };
    let data;
    try {
        data = await request("/mcomment/v1/cmtlist", {
            method: "POST",
            params,
        });
    } catch (error) {
        console.warn("[kugou-lite] comments failed", error);
        LAST_COMMENT_ERROR =
            "评论接口异常：" +
            ((error && (error.message || error.errmsg)) || String(error)) +
            (cookie.token ? "（已带 token）" : "（插件内 token 为空，登录态没同步进来）");
        throw new Error(LAST_COMMENT_ERROR);
    }
    // 响应形态兼容：{data:{list}} / {data:[...]} / {list} / 直接数组
    const payload = data.data !== undefined ? data.data : data;
    const rows = Array.isArray(payload)
        ? payload
        : (payload && (payload.list || payload.comments || payload.comment_list)) || [];
    if (!rows.length) {
        // status=1 但评论数为 0 属于正常空态（新歌/冷门歌确实没有评论），不再当作错误
        return { isEnd: true, data: [] };
    }
    const comments = rows
        .map(row => {
            const user = row.user || row.user_info || {};
            return {
                id: String(row.id || row.commentid || ""),
                nickName: user.nickname || row.nickname || row.username || "酷狗用户",
                avatar: user.user_pic || user.pic || row.user_pic || "",
                comment: row.content || row.comment || "",
                like: Number(row.praise_num || row.like_count || 0),
                createdAt: Number(row.addtime || row.create_time || 0) * 1000,
                location: row.user_ip_location || row.ip_location || "",
                replies: [],
            };
        })
        .filter(item => item.comment);
    if (!comments.length && rows.length) {
        LAST_COMMENT_ERROR = "评论返回了 " + rows.length + " 条原始数据但字段解析后为空";
    } else if (comments.length) {
        LAST_COMMENT_ERROR = "";
    } else {
        LAST_COMMENT_ERROR = "";
    }
    if (!comments.length) {
        const ne = await neComments(musicItem, page);
        if (ne && ne.data.length) {
            return ne;
        }
    }
    return { isEnd: rows.length < 30, data: comments };
}


/* ------------------------------------------------------------------ *
 * v3.3.1：QQ 封面地址修正（M000，之前整片 404）；网易云假链不再交给播放器（E_DECODE）；
 *          无酷狗 hash 的曲目走网易云歌词；换源结果带上 originSource / originArtwork。
 * 账号能力下沉（v3.3.0）：微信扫码登录 / 我的信息 / 每日签到
 *
 * 【为什么搬进插件】这三块原来在 App 里实现（api.ts 900+ 行），改一行就要发版；
 * 插件侧已有 request / sessionCookie / DEVICE，搬进来后 App 只留适配层。
 * 【能测到哪一步】二维码生成可匿名实测；账号信息与签到必须有真实登录态，
 * 所以未登录时错误信息必须可读（比如 51002），真机排查就靠这一行字。
 * ------------------------------------------------------------------ */

/** 概念版 RSA 公钥（登录 v7 / 账号接口的 pk 字段） */
const LITE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDECi0Np2UR87scwrvTr72L6oO01rBbbBPriSDFPxr3Z5syug0O24QyQO8bg27+0+4kBzTBTBOZ/WWU0WryL1JSXRTXLgFVxtzIY41Pe7lPOgsfTCn5kZcvKhYKJesKnnJDNr5/abvTGf+rHG3YRwsCHcQ08/q6ifSioBszvb3QiwIDAQAB
-----END PUBLIC KEY-----`;

const WX_APPID = "wx72b795aca60ad321";
const WX_SECRET = "33e486041e5e25729a4e3d2da7502f9a";
const WX_API = "https://api.weixin.qq.com";
const WX_OPEN = "https://open.weixin.qq.com";

/** 最小 PEM→DER 解析：只需要取出 RSA 的 n 与 e，不引第三方库 */
function pemToDer(pem) {
    const body = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const bytes = [];
    let buffer = 0;
    let bits = 0;
    for (const char of body) {
        if (char === "=") break;
        const value = alphabet.indexOf(char);
        if (value < 0) continue;
        buffer = (buffer << 6) | value;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 0xff);
        }
    }
    return bytes;
}

function parseDer(bytes, offset = 0) {
    const tag = bytes[offset] || 0;
    let index = offset + 1;
    let length = bytes[index] || 0;
    index += 1;
    if (length & 0x80) {
        const count = length & 0x7f;
        length = 0;
        for (let i = 0; i < count; i += 1) {
            length = (length << 8) | (bytes[index] || 0);
            index += 1;
        }
    }
    return { tag, start: index, length };
}

function bytesToHex(bytes) {
    let hex = "";
    for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
    return hex;
}

/** 取模数与指数，返回十六进制串（交给 big-integer） */
function rsaKeyHex(pem) {
    const der = pemToDer(pem);
    const outer = parseDer(der, 0);
    const algorithm = parseDer(der, outer.start);
    const bitString = parseDer(der, algorithm.start + algorithm.length);
    const rsaSeq = parseDer(der, bitString.start + 1);
    const modulus = parseDer(der, rsaSeq.start);
    const exponent = parseDer(der, modulus.start + modulus.length);
    const slice = node => der.slice(node.start, node.start + node.length);
    return {
        nHex: bytesToHex(slice(modulus)),
        eHex: bytesToHex(slice(exponent)),
    };
}

/**
 * 与客户端一致的 RSA：明文定长左对齐、尾部补零后做裸 RSA（modPow），输出定长小写 hex。
 * 注意别用 PKCS#1 v1.5 填充——服务端解不开，登录必然失败（这是踩过的坑）。
 */
function rsaEncryptRaw(plain, pem) {
    const { nHex, eHex } = rsaKeyHex(pem);
    const n = bigInt(nHex, 16);
    const e = bigInt(eHex, 16);
    const keyBytes = Math.ceil(n.toString(2).length / 8);

    const bytes = [];
    for (const char of plain) {
        const code = char.codePointAt(0);
        if (code < 0x80) bytes.push(code);
        else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        else bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
    if (bytes.length > keyBytes) throw new Error("[kugou-lite] RSA 明文超出密钥长度");

    let block = bigInt.zero;
    for (const byte of bytes) block = block.multiply(256).add(byte);
    for (let i = 0; i < keyBytes - bytes.length; i += 1) block = block.multiply(256);

    return block.modPow(e, n).toString(16).padStart(keyBytes * 2, "0");
}

function aesEncryptHex(plain, key, iv) {
    const encrypted = CryptoJS.AES.encrypt(plain, CryptoJS.enc.Utf8.parse(key), {
        iv: CryptoJS.enc.Utf8.parse(iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
    });
    return CryptoJS.enc.Hex.stringify(encrypted.ciphertext);
}

function aesDecryptHex(cipherHex, rawKey) {
    const keyText = md5(rawKey).slice(0, 32);
    const params = CryptoJS.lib.CipherParams.create({
        ciphertext: CryptoJS.enc.Hex.parse(cipherHex),
    });
    return CryptoJS.AES.decrypt(params, CryptoJS.enc.Utf8.parse(keyText), {
        iv: CryptoJS.enc.Utf8.parse(keyText.slice(16)),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
    }).toString(CryptoJS.enc.Utf8);
}

async function wxHttpText(url, options) {
    const opt = options || {};
    const res = await axios({
        url,
        method: opt.method || "GET",
        headers: Object.assign({ "User-Agent": UA }, opt.headers || {}),
        data: opt.body,
        timeout: opt.timeout || T.normal,
        validateStatus: () => true,
        responseType: "text",
        transformResponse: data => data,
    });
    return typeof res.data === "string" ? res.data : JSON.stringify(res.data);
}

/** 微信扫码：公众号 ticket → qrconnect uuid */
async function wxQrCreate() {
    const tokenText = await wxHttpText(
        `${WX_API}/cgi-bin/token?grant_type=client_credential&appid=${WX_APPID}&secret=${WX_SECRET}`
    );
    const tokenData = JSON.parse(tokenText);
    if (!tokenData || !tokenData.access_token) {
        throw new Error(`[kugou-lite] 微信登录初始化失败：${(tokenData && tokenData.errmsg) || "empty"}`);
    }
    const ticketText = await wxHttpText(
        `${WX_API}/cgi-bin/ticket/getticket?access_token=${tokenData.access_token}&type=2`
    );
    const ticketData = JSON.parse(ticketText);
    if (!ticketData || ticketData.errcode !== 0 || !ticketData.ticket) {
        throw new Error(`[kugou-lite] 微信票据获取失败：${(ticketData && ticketData.errmsg) || "empty"}`);
    }
    const timestamp = Date.now();
    const noncestr = md5(randomStr(16));
    const signature = CryptoJS.SHA1(
        `appid=${WX_APPID}&noncestr=${noncestr}&sdk_ticket=${ticketData.ticket}&timestamp=${timestamp}`
    ).toString();
    const connectText = await wxHttpText(
        `${WX_OPEN}/connect/sdk/qrconnect?appid=${WX_APPID}&noncestr=${noncestr}&timestamp=${timestamp}&scope=snsapi_userinfo&signature=${signature}`
    );
    const connect = JSON.parse(connectText);
    if (!connect || connect.errcode !== 0 || !connect.uuid) {
        throw new Error(`[kugou-lite] 微信二维码生成失败：${(connect && connect.errmsg) || "empty"}`);
    }
    return {
        uuid: String(connect.uuid),
        content: `${WX_OPEN}/connect/confirm?uuid=${connect.uuid}`,
    };
}

/** 长轮询：408 等待 / 404 已扫 / 405 已确认带 wx_code / 402 过期 */
async function wxQrPoll(uuid) {
    const text = await wxHttpText(
        `https://long.open.weixin.qq.com/connect/l/qrconnect?f=json&uuid=${encodeURIComponent(uuid)}`,
        { timeout: 30000 }
    );
    let data;
    try {
        data = JSON.parse(text);
    } catch (e) {
        throw new Error("[kugou-lite] 微信扫码状态解析失败");
    }
    return { code: Number(data && data.wx_errcode) || 0, wxCode: (data && data.wx_code) || "" };
}

/** 用微信授权 code 换酷狗登录态（/v6/login_by_openplat） */
async function wxLoginByCode(code) {
    const oauthText = await wxHttpText(
        `${WX_API}/sns/oauth2/access_token?appid=${WX_APPID}&secret=${WX_SECRET}&code=${encodeURIComponent(
            code
        )}&grant_type=authorization_code`
    );
    const oauth = JSON.parse(oauthText);
    if (!oauth || !oauth.access_token || !oauth.openid) {
        throw new Error(`[kugou-lite] 微信授权失败：${(oauth && oauth.errmsg) || "empty"}`);
    }
    const dateTime = Date.now();
    const randomKey = randomStr(16, "0123456789abcdef");
    const aesKey = md5(randomKey);
    const paramsHex = aesEncryptHex(JSON.stringify({ access_token: oauth.access_token }), aesKey, aesKey.slice(16));
    const pk = rsaEncryptRaw(
        JSON.stringify({ clienttime_ms: dateTime, key: randomKey }),
        LITE_PUBLIC_KEY
    ).toUpperCase();

    const body = JSON.stringify({
        dev: DEVICE.dev,
        force_login: 1,
        partnerid: 36,
        clienttime_ms: dateTime,
        t1: aesEncryptHex(`|${dateTime}`, "5e4ef500e9597fe004bd09a46d8add98", "04bd09a46d8add98"),
        t2: aesEncryptHex(
            `${DEVICE.guid}|0f607264fc6318a92b9e13c65db7cd3c|${DEVICE.mac}|${DEVICE.dev}|${dateTime}`,
            "fd14b35e3f81af3817a20ae7adae7020",
            "17a20ae7adae7020"
        ),
        t3: "MCwwLDAsMCwwLDAsMCwwLDA=",
        openid: oauth.openid,
        params: paramsHex,
        pk,
    });

    const clienttime = Math.floor(dateTime / 1000);
    const params = {
        appid: APPID,
        clientver: CLIENTVER,
        clienttime,
        dfid: DEVICE.dfid,
        mid: DEVICE.mid,
        uuid: "-",
    };
    params.signature = signature(params, body);
    const query = Object.keys(params)
        .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
        .join("&");

    const text = await wxHttpText(`${GATEWAY}/v6/login_by_openplat?${query}`, {
        method: "POST",
        headers: {
            "User-Agent": UA,
            "Content-Type": "application/json",
            "x-router": "login.user.kugou.com",
        },
        body,
    });
    let result;
    try {
        result = JSON.parse(text);
    } catch (e) {
        throw new Error(`[kugou-lite] 微信登录返回非 JSON：${text.slice(0, 80)}`);
    }
    if (!result || result.status !== 1) {
        throw new Error(`[kugou-lite] 微信登录失败：${result?.error_msg || result?.error || "status=" + result?.status}`);
    }
    const info = result.data || {};
    let token = info.token || "";
    if (info.secu_params) {
        try {
            const parsed = JSON.parse(aesDecryptHex(info.secu_params, randomKey));
            token = parsed.token || token;
            if (parsed.userid) info.userid = parsed.userid;
        } catch (e) {
            /* 解不开就用明文 token */
        }
    }
    if (!token) throw new Error("[kugou-lite] 微信登录没有返回 token");
    const cookie = {
        token: String(token),
        userid: String(info.userid || info.user_id || info.uid || 0),
        dfid: DEVICE.dfid,
        mid: DEVICE.mid,
    };
    sessionCookie = cookie;
    return {
        token: cookie.token,
        userid: cookie.userid,
        dfid: cookie.dfid,
        mid: cookie.mid,
        credential: JSON.stringify(cookie),
    };
}

/**
 * 补全 userid：扫码登录有时候只给 token 不给 userid（App 侧落盘成 0），
 * 网关按「token 与 userid 必须配对」校验，userid=0 的请求一律 51002。
 * 这里用 token 去查一次「我的信息」，把真实 userid 回填到当前 cookie 对象上（同一进程立即生效）。
 */
async function ensureUserid(cookie) {
    if (!cookie || !cookie.token) return cookie;
    if (cookie.userid && String(cookie.userid) !== "0") return cookie;
    try {
        const info = await fetchAccountInfo();
        if (info && info.userid && String(info.userid) !== "0") {
            cookie.userid = String(info.userid);
            if (sessionCookie && sessionCookie.token === cookie.token) {
                sessionCookie.userid = cookie.userid;
            }
        }
    } catch (e) {
        /* 查不到就保持原样，由下游错误原文说明 */
    }
    return cookie;
}

/** 我的信息：未登录直接返回 null，让 App 显示「未登录」而不是报红 */
async function fetchAccountInfo() {
    const cookie = userCookie();
    if (!cookie.token) return null;
    const clienttime = Math.floor(Date.now() / 1000);
    const p = rsaEncryptRaw(JSON.stringify({ token: cookie.token, clienttime }), LITE_PUBLIC_KEY).toUpperCase();
    const data = await request("/v3/get_my_info", {
        method: "POST",
        params: { plat: 1 },
        data: { visit_time: clienttime, usertype: 1, p, userid: Number(cookie.userid) || 0 },
        headers: { "x-router": "usercenter.kugou.com" },
    });
    const body = (data && data.data && data.data.data) || (data && data.data) || {};
    if (!body || (!body.nickname && !body.userid && !body.vip_type)) return null;
    return {
        userid: String(body.userid || cookie.userid || 0),
        nickname: body.nickname || (body.info && body.info.nickname) || "",
        avatar: body.pic || body.user_pic || body.pic_url || (body.info && body.info.pic) || "",
        vipType: Number(body.vip_type || body.vipType || 0),
        vipEndTime: Number(body.vip_end_time || body.vipEndTime || 0),
    };
}

/** 北京日期（签到按服务端的「今天」算，不能用设备本地时区） */
function beijingDate() {
    const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-${String(
        now.getUTCDate()
    ).padStart(2, "0")}`;
}

/**
 * 每日签到：VIP 听歌时长 + 听歌升级奖励。
 * 512/13 这类「今日已领取」是成功不是失败（131001），别把它报成红字。
 */
async function checkInOnce(force) {
    const cookie = userCookie();
    if (!cookie.token) throw new Error("[kugou-lite] 未登录：签到需要先扫码登录");
    // userid 缺失（扫码只回了 token）会让网关判 51002，先补一次
    await ensureUserid(cookie);
    const today = beijingDate();
    if (!force && CHECKIN_CACHE.date === today && CHECKIN_CACHE.ok) return CHECKIN_CACHE;

    const messages = [];
    let ok = false;
    try {
        const clienttime = Math.floor(Date.now() / 1000);
        const params = {
            dfid: cookie.dfid || DEVICE.dfid,
            mid: cookie.mid || DEVICE.mid,
            uuid: "-",
            appid: APPID,
            clientver: CLIENTVER,
            clienttime,
            token: cookie.token,
            userid: cookie.userid,
            source_id: 90139,
            receive_day: today,
        };
        params.signature = signature(params, "");
        const query = Object.keys(params)
            .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
            .join("&");
        const res = await axios({
            url: `${GATEWAY}/youth/v1/recharge/receive_vip_listen_song?${query}`,
            method: "POST",
            headers: {
                "User-Agent": UA,
                "Content-Type": "application/x-www-form-urlencoded",
                Cookie: `token=${cookie.token}; userid=${cookie.userid || 0}`,
            },
            timeout: T.normal,
            validateStatus: () => true,
        });
        const data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
        if (data && data.status === 1) {
            ok = true;
            messages.push("签到成功");
        } else if (Number(data && data.error_code) === 131001) {
            ok = true;
            messages.push("今日已领取");
        } else if (Number(data && data.error_code) === 51002) {
            messages.push("登录态没同步到插件(51002)：回账号页点「同步登录态」再签到");
        } else {
            messages.push(
                (data && data.error_msg) ||
                    `签到失败(status=${data?.status ?? "-"},code=${data?.error_code ?? "-"})`
            );
        }
    } catch (e) {
        messages.push(String((e && e.message) || e));
    }

    try {
        const clienttime = Math.floor(Date.now() / 1000);
        const params = {
            dfid: cookie.dfid || DEVICE.dfid,
            mid: cookie.mid || DEVICE.mid,
            uuid: "-",
            appid: APPID,
            clientver: CLIENTVER,
            clienttime,
            token: cookie.token,
            userid: cookie.userid,
            kugouid: Number(cookie.userid) || 0,
            ad_type: 1,
        };
        params.signature = signature(params, "");
        const query = Object.keys(params)
            .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
            .join("&");
        const res = await axios({
            url: `${GATEWAY}/youth/v1/listen_song/upgrade_vip_reward?${query}`,
            method: "POST",
            headers: {
                "User-Agent": UA,
                Cookie: `token=${cookie.token}; userid=${cookie.userid || 0}`,
            },
            timeout: T.normal,
            validateStatus: () => true,
        });
        const data = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
        if (data && data.status === 1) messages.push("VIP 时长已领取");
    } catch (e) {
        /* 第二项失败不影响签到结论 */
    }

    CHECKIN_CACHE = { date: today, ok, message: messages.join(" · "), at: Date.now() };
    return CHECKIN_CACHE;
}

let CHECKIN_CACHE = { date: "", ok: false, message: "", at: 0 };


/* ------------------------------ 导入（分享链） ------------------------------ */

const SHARE_UA =
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

function pickShareUrl(text) {
    const s = String(text || "");
    return (s.match(/https?:\/\/[^\s"']+/) || [""])[0].replace(/[),.。，！!？?"'』」]+$/, "");
}

async function fetchSharePage(url) {
    const res = await axios({
        url,
        method: "GET",
        responseType: "text",
        headers: {
            "User-Agent": SHARE_UA,
            Referer: "https://www.kugou.com/",
            Accept: "text/html,application/json;q=0.9,*/*;q=0.8",
        },
        timeout: 10_000,
        validateStatus: () => true,
        maxRedirects: 5,
    });
    return { status: res.status, finalUrl: String(res.request?.res?.responseUrl || url), text: String(res.data || "") };
}

/** 从分享页里找歌单的 global_collection_id（短链打开后页面里都有这一段） */
function parseCollectionId(text) {
    const html = String(text || "");
    const patterns = [
        /global_collection_id\s*[:=]\s*["']([^"']+)["']/i,
        /"global_collection_id"\s*:\s*"([^"]+)"/i,
        /gcid=([A-Za-z0-9_]+)/i,
        /collection_\d+_\d+_\d+/,
    ];
    for (const re of patterns) {
        const m = re.exec(html);
        if (m) return m[1] || m[0];
    }
    return "";
}

/** 单曲分享页：拿 hash（酷狗单曲唯一标识），再走 getMusicInfo 补全 */
function parseSongHash(text) {
    const html = String(text || "");
    const patterns = [
        /"hash"\s*:\s*"([0-9A-Fa-f]{32})"/,
        /data-hash=["']([0-9A-Fa-f]{32})["']/,
        /hash=([0-9A-Fa-f]{32})/,
    ];
    for (const re of patterns) {
        const m = re.exec(html);
        if (m) return m[1];
    }
    return "";
}

async function importMusicItem(urlLike) {
    const url = pickShareUrl(urlLike);
    if (!url || !/kugou\.com/.test(url)) return null;
    try {
        const page = await fetchSharePage(url);
        const hash = parseSongHash(page.text);
        if (!hash) return null;
        return await kugouSongByHash(hash);
    } catch (e) {
        console.warn("[kugou-lite] importMusicItem failed", e);
        return null;
    }
}

/**
 * 导入酷狗歌单。
 * 支持：www.kugou.com/yy/special/single/<id>.html、m.kugou.com/share/zlist.html?listid=、
 *      以及 t1.kugou.com 这类短链（先跟随跳转，再从落地页抓 global_collection_id）。
 * 抓不到 id 就返回 null，不瞎猜一个 id 去请求（那会导进别人的歌单）。
 */
async function importMusicSheet(urlLike) {
    const url = pickShareUrl(urlLike);
    if (!url || !/kugou\.com/.test(url)) return null;
    try {
        const page = await fetchSharePage(url);
        const gcid = parseCollectionId(page.text) || parseCollectionId(page.finalUrl);
        if (!gcid) {
            console.warn("[kugou-lite] 分享页里没找到 global_collection_id", page.finalUrl);
            return null;
        }
        const songs = [];
        for (let pageNo = 1; pageNo <= 20; pageNo += 1) {
            const res = await kugouPlaylistInfo({ rawId: gcid }, pageNo);
            if (!res || !res.musicList || !res.musicList.length) break;
            songs.push(...res.musicList);
            if (res.isEnd) break;
        }
        // 按「歌名归一 + 歌手 + 时长」去重：同一链接导两次队列不该变长
        const seen = new Set();
        return songs.filter(item => {
            const key = `${neNorm(item.title)}|${neArtistKey(item.artist)}|${Math.round(
                Number(item.duration || 0) / 1000
            )}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    } catch (e) {
        console.warn("[kugou-lite] importMusicSheet failed", e);
        return null;
    }
}

module.exports = {
    platform: "kugou-lite",
    version: "3.5.2",
    author: "FreeTune",
    description: "夏风Pro 3.5.2（歌词修复 + 导入导出 + 歌词搜索）：修正酷狗歌词候选 song/singer 颠倒导致的「永远没词」；新增分享链导入、歌单导出、按关键词搜歌词",
    defaultSearchType: "music",
    supportedSearchType: ["music", "album", "artist", "sheet", "mv", "lyric"],
    // 协议 v2：声明本包里的"平台"及各平台具备的能力。
    // App 只按这张表显示板块；某平台没有的能力，对应入口直接不出现。
    vendors: [
        {
            id: "kugou",
            name: "酷狗概念版",
            priority: 1,
            abilities: { search: 1, play: 1, lyric: 1, comment: 1, mv: 1, rank: 1, sheet: 1, album: 1, artist: 1, login: "qr" },
        },
        {
            id: "netease",
            name: "网易云",
            priority: 2,
            abilities: { search: 1, play: 1, lyric: 1, comment: 1, mv: 1, rank: 1, sheet: 1, album: 1, artist: 1, login: "cookie" },
        },
        {
            id: "qq",
            name: "QQ音乐",
            priority: 3,
            abilities: { search: 1, play: 0, lyric: 0, comment: 0, mv: 0, rank: 1, sheet: 1, album: 1, artist: 0 },
        },
    ],

    userVariables: [
        {
            key: "cookie",
            name: "登录 Cookie",
            hint: "在设置 → 酷狗概念版账号里登录后自动写入，一般无需手填",
        },
    ],

    async search(query, page, type) {
        const keyword = String(query || "").trim();
        const currentPage = page || 1;
        const pagesize = 30;
        if (!keyword) {
            return { isEnd: true, data: [] };
        }
        try {
            if (type === "album") {
                return await searchAlbum(keyword, currentPage, pagesize);
            }
            if (type === "artist") {
                return await searchArtist(keyword, currentPage, pagesize);
            }
            if (type === "sheet") {
                return await searchSheet(keyword, currentPage, pagesize);
            }
            if (type === "mv") {
                return await searchMv(keyword, currentPage, pagesize);
            }
            // App 的「搜索歌词」面板走的是 search(q, page, 'lyric')，不是单独的 searchLyric
            if (type === "lyric") {
                return await searchLyric(keyword, currentPage);
            }
            return await searchSong(keyword, currentPage, pagesize);
        } catch (error) {
            console.warn("[kugou-lite] search failed", error);
            return { isEnd: true, data: [] };
        }
    },

    getMediaSource,
    getMusicInfo,
    getLyric,
    getTopLists,
    getTopListDetail,
    getPlaylistInfo,
    getAlbumInfo,
    getRecommendPlaylistTags,
    getRecommendPlaylistsByTag,
    getMusicComments,
    getCommentDebug,
    getMusicMVs,
    getVideoUrl,
    getMvList,
    getArtistImages: neArtistImages,
    searchLyric,
    getLyricById,
    exportPlaylist,
    importMusicItem,
    importMusicSheet,

    /* ---------------- 协议 v2 鉴权（扫码登录在插件内完成） ---------------- */

    getAuthStatus() {
        const cookie = userCookie();
        return {
            loggedIn: !!cookie.token,
            // 兼容旧字段：App 的「同步登录态」按钮靠它们给用户回显
            hasToken: !!cookie.token,
            tokenLength: String(cookie.token || "").length,
            userid: cookie.userid || "",
            // 诊断用：token 是从进程内扫码拿的，还是 App 推过来的 env 变量；
            // 设备号是否一致（不一致就是「token 属于另一台设备」这类 51002 的根源）
            source: sessionCookie ? "session" : "env",
            useridMissing: !cookie.userid || String(cookie.userid) === "0",
            dfid: DEVICE.dfid,
            mid: String(cookie.mid || DEVICE.mid),
        };
    },

    async loginQrCreate() {
        const data = await qrRequest("/v2/qrcode", {
            type: 1,
            plat: 4,
            qrcode_txt: `https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=${APPID}&`,
        });
        const key = data?.data?.qrcode;
        if (!key) {
            throw new Error(
                `[kugou-lite] 二维码获取失败(${data?.error_code || data?.status || "unknown"})`
            );
        }
        return {
            key: String(key),
            qrUrl: `https://h5.kugou.com/apps/loginQRCode/html/index.html?qrcode=${key}`,
            qrImage: data?.data?.qrcode_img,
        };
    },

    async loginQrPoll(key) {
        const data = await qrRequest("/v2/get_userinfo_qrcode", {
            plat: 4,
            qrcode: key,
        });
        const d = data?.data || {};
        const status = Number(d.status) || 0;
        if (status === 4 && d.token) {
            // 带上 dfid/mid：token 与设备绑定，App 落盘时要原样存下来，
            // 下次启动推回插件的是同一台「设备」，否则服务器会判 token 不属于本机
            const cookie = {
                token: String(d.token),
                userid: String(d.userid || d.user_id || d.uid || 0),
                dfid: DEVICE.dfid,
                mid: DEVICE.mid,
            };
            // 立即生效：后续取链/评论直接用这份 cookie，App 落盘后再回推也不冲突
            sessionCookie = cookie;
            return {
                status: "success",
                credential: JSON.stringify(cookie),
            };
        }
        return {
            status: QR_STATUS[status] || "failed",
            message: d.error || d.message,
        };
    },

    logout() {
        sessionCookie = null;
        return { loggedOut: true };
    },

    /* ---------------- 账号能力下沉（v3.3.0） ---------------- */

    async loginWxCreate() {
        return await wxQrCreate();
    },

    async loginWxPoll(uuid) {
        return await wxQrPoll(uuid);
    },

    async loginByWx(code) {
        return await wxLoginByCode(code);
    },

    async getAccountInfo() {
        return await fetchAccountInfo();
    },

    async checkIn(force) {
        return await checkInOnce(!!force);
    }, 

    /** 兼容旧名 */
    getMusicSheetInfo: getPlaylistInfo,
    getRecommendSheetTags: getRecommendPlaylistTags,
    getRecommendSheetsByTag: getRecommendPlaylistsByTag,
};
