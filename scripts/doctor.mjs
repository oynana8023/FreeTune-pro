#!/usr/bin/env node
/**
 * 音源探针（doctor）
 *
 * 目的：把「插件里某个能力到底通不通」变成一张可复制给别人看的表。
 * 以前只能靠「我这边没数据」这一句话判断，分不清是没装对、被风控、还是接口改了。
 *
 * 用法：
 *   node scripts/doctor.mjs                 # 跑全部，表格输出
 *   node scripts/doctor.mjs --vendor qq     # 只跑 QQ
 *   node scripts/doctor.mjs --json out.json # 结果同时落盘，便于贴给别人
 *
 * 退出码：0 全部通过；1 有 fail；2 参数错误。
 *
 * 注意：本脚本只发只读 GET/POST，不登录、不写 Cookie、不下载音频，
 * 因此「取链为空」在未登录时属于预期结果，会标成 skip 而不是 fail。
 */
import fs from 'node:fs';

const UA =
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

const args = process.argv.slice(2);
const only = (() => {
    const i = args.indexOf('--vendor');
    return i >= 0 ? String(args[i + 1] || '').toLowerCase() : '';
})();
const outFile = (() => {
    const i = args.indexOf('--json');
    return i >= 0 ? String(args[i + 1] || '') : '';
})();

const results = [];

function record(vendor, name, status, detail) {
    results.push({ vendor, name, status, detail });
    const mark = status === 'ok' ? '✓' : status === 'skip' ? '-' : '✗';
    console.log(`${mark} [${vendor}] ${name} — ${detail}`);
}

async function timed(fn) {
    const started = Date.now();
    try {
        const value = await fn();
        return { value, ms: Date.now() - started };
    } catch (e) {
        return { error: e, ms: Date.now() - started };
    }
}

async function get(url, opts = {}) {
    const res = await fetch(url, {
        headers: {
            'User-Agent': UA,
            Referer: 'https://y.qq.com/',
            ...(opts.headers || {}),
        },
        signal: AbortSignal.timeout(opts.timeout || 12_000),
    });
    const text = await res.text();
    return { status: res.status, text };
}

async function postJson(url, body, headers = {}) {
    const res = await fetch(url, {
        method: 'POST',
        headers: {
            'User-Agent': UA,
            Referer: 'https://y.qq.com/',
            'Content-Type': 'application/json',
            ...headers,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12_000),
    });
    const text = await res.text();
    return { status: res.status, text };
}

function parse(text) {
    try {
        return JSON.parse(text);
    } catch {
        // JSONP: callback({...})
        const m = /^[\w$.]*\(([\s\S]*)\)\s*;?\s*$/.exec(text.trim());
        if (m) {
            try {
                return JSON.parse(m[1]);
            } catch {
                return null;
            }
        }
        return null;
    }
}

/* ------------------------------ QQ ------------------------------ */

async function doctorQQ() {
    // 1) 搜索：插件主用的 shc，以及备用的 c.y
    const search = await timed(() =>
        get(
            'https://shc.y.qq.com/soso/fcgi-bin/search_for_qq_cp?w=%E8%BF%87%E7%81%AB&format=json&p=1&n=5&cr=1&platform=yqq',
        ),
    );
    if (search.error) {
        record('qq', '搜索 shc', 'fail', `${search.ms}ms · ${search.error.message}`);
        return;
    }
    const sBody = parse(search.value.text);
    const songs = sBody?.data?.song?.list || [];
    record(
        'qq',
        '搜索 shc',
        search.value.status === 200 && songs.length ? 'ok' : 'fail',
        `${search.value.status} · ${songs.length} 首 · ${search.ms}ms`,
    );

    const backup = await timed(() =>
        get(
            'https://c.y.qq.com/soso/fcgi-bin/client_search_cp?w=%E8%BF%87%E7%81%AB&format=json&p=1&n=5',
        ),
    );
    if (!backup.error) {
        const bBody = parse(backup.value.text);
        const bSongs = bBody?.data?.song?.list || [];
        record(
            'qq',
            '搜索 c.y（备用）',
            backup.value.status === 200 && bSongs.length ? 'ok' : 'fail',
            `${backup.value.status} · ${bSongs.length} 首`,
        );
    } else {
        record('qq', '搜索 c.y（备用）', 'fail', backup.error.message);
    }

    const sample = songs[0] || {};
    const mid = sample.songmid || '002bongo1BDtKz';
    const albumMid = sample.albummid || '003ecNHF2ZoaDe';

    // 2) 曲目详情（musicu）
    const detail = await timed(() =>
        postJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
            comm: { ct: 24, cv: 0 },
            req: {
                module: 'music.pf_song_detail_svr',
                method: 'get_song_detail_yqq',
                param: { song_mid: mid },
            },
        }),
    );
    const dBoy = detail.error ? null : parse(detail.value.text);
    const track = dBoy?.req?.data?.track_info || dBoy?.req?.data?.info;
    record(
        'qq',
        '曲目详情',
        detail.error || !dBoy ? 'fail' : track ? 'ok' : 'fail',
        detail.error ? detail.error.message : `${detail.value.status} · ${mid}`,
    );

    // 3) 歌词
    const lyric = await timed(() =>
        get(
            `https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg?songmid=${encodeURIComponent(mid)}&format=json&nobase64=1&g_tk=5381`,
        ),
    );
    const lBody = lyric.error ? null : parse(lyric.value.text);
    const lrc = lBody?.lyric || '';
    record(
        'qq',
        '歌词',
        lyric.error || !lrc ? 'fail' : 'ok',
        lyric.error ? lyric.error.message : `${lyric.value.status} · ${lrc.length} 字节`,
    );

    // 4) 榜单
    const rank = await timed(() =>
        get('https://c.y.qq.com/v8/fcg-bin/fcg_myqq_toplist.fcg?format=json&g_tk=5381&uin=0&needNewCode=1&platform=h5'),
    );
    const rBody = rank.error ? null : parse(rank.value.text);
    const rankCount = rBody?.data?.topList?.length || 0;
    record(
        'qq',
        '榜单',
        rank.error || !rankCount ? 'fail' : 'ok',
        rank.error ? rank.error.message : `${rankCount} 个榜单`,
    );

    // 5) 歌单分类
    const diss = await timed(() =>
        get(
            'https://c.y.qq.com/splcloud/fcgi-bin/fcg_get_diss_by_tag.fcg?format=json&g_tk=5381&categoryId=10000000&sortId=5&sin=0&ein=9',
        ),
    );
    const dissBody = diss.error ? null : parse(diss.value.text);
    const dissCount = dissBody?.data?.list?.length || 0;
    record(
        'qq',
        '歌单分类',
        diss.error || !dissCount ? 'fail' : 'ok',
        diss.error ? diss.error.message : `${dissCount} 张`,
    );

    // 6) 专辑
    const album = await timed(() =>
        get(
            `https://c.y.qq.com/v8/fcg-bin/fcg_v8_album_detail_cp.fcg?albummid=${encodeURIComponent(albumMid)}&format=json&newsong=1`,
        ),
    );
    const aBody = album.error ? null : parse(album.value.text);
    // 2026-12 起曲目列表从 data.list 搬到了 data.getSongInfo，两个都认
    const aRoot = aBody?.data || {};
    const aCount = (Array.isArray(aRoot.getSongInfo) ? aRoot.getSongInfo.length : 0) ||
        (Array.isArray(aRoot.list) ? aRoot.list.length : 0);
    record(
        'qq',
        '专辑详情',
        album.error || !aCount ? 'fail' : 'ok',
        album.error ? album.error.message : `${aCount} 首`,
    );

    // 7) 取链（未登录必然空，这里只验接口可达，不判失败）
    const vkey = await timed(() =>
        postJson('https://u.y.qq.com/cgi-bin/musicu.fcg', {
            comm: { ct: 24, cv: 0, uin: '0' },
            req: {
                module: 'vkey.GetVkeyServer',
                method: 'CgiGetVkey',
                param: { guid: '10000', songmid: [mid], songtype: [0], uin: '0', loginflag: 0, platform: '20' },
            },
        }),
    );
    const vBody = vkey.error ? null : parse(vkey.value.text);
    const purl = vBody?.req?.data?.midurlinfo?.[0]?.purl || '';
    record(
        'qq',
        '取链（匿名）',
        vkey.error ? 'fail' : purl ? 'ok' : 'skip',
        vkey.error ? vkey.error.message : purl ? '匿名也有直链' : '接口可达，但未登录拿不到直链（预期）',
    );
}

/* ------------------------------ 酷狗 ------------------------------ */

async function doctorKugou() {
    const search = await timed(() =>
        get(
            'https://lyrics.kugou.com/search?ver=1&man=yes&client=pc&keyword=%E8%BF%87%E7%81%AB%20%E5%BC%A0%E4%BF%A1%E5%93%B2',
        ),
    );
    if (search.error) {
        record('kugou', '歌词检索', 'fail', search.error.message);
        return;
    }
    const body = parse(search.value.text);
    const list = body?.candidates || [];
    record(
        'kugou',
        '歌词检索',
        search.value.status === 200 && list.length ? 'ok' : 'fail',
        `${search.value.status} · ${list.length} 个候选`,
    );
    if (!list.length) return;

    const first = list[0];
    // 关键项：song/singer 是否颠倒（这是 3.4.2 里歌词全空的直接原因）
    const swapped = String(first.song || '') !== '过火';
    record(
        'kugou',
        '候选字段方向',
        swapped ? 'skip' : 'ok',
        `song=${first.song || ''} / singer=${first.singer || ''}`,
    );

    const download = await timed(() =>
        get(
            `https://lyrics.kugou.com/download?ver=1&client=pc&id=${encodeURIComponent(first.id)}&accesskey=${encodeURIComponent(first.accesskey)}&fmt=lrc&charset=utf8`,
            { headers: { Referer: 'https://www.kugou.com/' } },
        ),
    );
    if (download.error) {
        record('kugou', '歌词下载', 'fail', download.error.message);
        return;
    }
    const dBody = parse(download.value.text);
    const content = dBody?.content || '';
    let text = '';
    try {
        text = Buffer.from(content, 'base64').toString('utf8');
    } catch {
        text = '';
    }
    record(
        'kugou',
        '歌词下载',
        download.value.status === 200 && text.trim() ? 'ok' : 'fail',
        `${download.value.status} · ${text.length} 字节`,
    );
}

/* ------------------------------ 网易云 ------------------------------ */

async function doctorNetease() {
    const search = await timed(() =>
        get(
            'https://music.163.com/api/search/get?s=%E8%BF%87%E7%81%AB&type=1&limit=5&offset=0',
            { headers: { Referer: 'https://music.163.com/' } },
        ),
    );
    if (search.error) {
        record('netease', '搜索', 'fail', search.error.message);
        return;
    }
    const body = parse(search.value.text);
    const songs = body?.result?.songs || [];
    record(
        'netease',
        '搜索',
        search.value.status === 200 && songs.length ? 'ok' : 'fail',
        `${search.value.status} · ${songs.length} 首`,
    );

    if (!songs.length) return;
    const id = songs[0].id;
    const lyric = await timed(() =>
        get(`https://music.163.com/api/song/lyric?id=${id}&lv=-1&tv=-1`, {
            headers: { Referer: 'https://music.163.com/' },
        }),
    );
    const lBody = lyric.error ? null : parse(lyric.value.text);
    const lrc = lBody?.lrc?.lyric || '';
    record(
        'netease',
        '歌词',
        lyric.error || !lrc ? 'fail' : 'ok',
        lyric.error ? lyric.error.message : `${lrc.length} 字节`,
    );
}

/* ------------------------------ 主流程 ------------------------------ */

const vendors = [
    ['qq', doctorQQ],
    ['kugou', doctorKugou],
    ['netease', doctorNetease],
];

for (const [name, fn] of vendors) {
    if (only && only !== name) continue;
    try {
        await fn();
    } catch (e) {
        record(name, '整体', 'fail', String(e && e.message ? e.message : e));
    }
}

const failed = results.filter(item => item.status === 'fail');
console.log(`\n共 ${results.length} 项：通过 ${results.length - failed.length - results.filter(i => i.status === 'skip').length}，跳过 ${results.filter(i => i.status === 'skip').length}，失败 ${failed.length}`);

if (outFile) {
    fs.writeFileSync(
        outFile,
        JSON.stringify({ at: new Date().toISOString(), ua: UA, results }, null, 2),
        'utf8',
    );
    console.log(`已写入 ${outFile}`);
}

process.exit(failed.length ? 1 : 0);
