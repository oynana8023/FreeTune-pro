#!/usr/bin/env node
/**
 * FreeTune 插件校验器（协议 v2）
 *
 * 用法：
 *   npm run check:plugin -- plugins/kugou-lite.js
 *   npm run check:plugin -- plugins/manifest.json
 *   npm run check:plugin -- 某个外部源.js
 *
 * 只做静态/受控执行校验，不联网、不写盘。退出码 0 = 无 error，1 = 有 error。
 * 目的是让外部作者在提交前就能知道自己漏了什么，而不是装进 App 后才发现。
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const nodeRequire = createRequire(import.meta.url);

const METHOD_NAMES = [
    'search',
    'getMediaSource',
    'getLyric',
    'getMusicInfo',
    'getMusicSheetInfo',
    'getMusicComments',
    'getTopLists',
    'getTopListDetail',
    'getRecommendSheetTags',
    'getRecommendSheetsByTag',
    'getMusicMVs',
    'getVideoUrl',
    'getMvList',
    'getArtistList',
    'getNewAlbums',
    'getAlbumInfo',
    'getArtistWorks',
    'getArtistImages',
    'importMusicSheet',
    'importPlaylist',
    'importMusicItem',
    'searchLyric',
    'getLyricById',
    'exportPlaylist',
];

const errors = [];
const warnings = [];
const infos = [];

const file = process.argv[2];
if (!file) {
    console.error('用法: npm run check:plugin -- <插件.js | manifest.json>');
    process.exit(1);
}
if (!fs.existsSync(file)) {
    console.error(`文件不存在: ${file}`);
    process.exit(1);
}

const source = fs.readFileSync(file, 'utf8');

if (file.endsWith('.json')) {
    checkManifest(source, file);
    finish();
} else {
    checkPlugin(source, file);
    finish();
}

function checkManifest(text, name) {
    let json;
    try {
        json = JSON.parse(text);
    } catch (e) {
        errors.push(`manifest 不是合法 JSON: ${e.message}`);
        return;
    }
    const packages = Array.isArray(json?.packages)
        ? json.packages
        : Array.isArray(json?.plugins)
          ? json.plugins
          : null;
    if (!packages) {
        errors.push('manifest 缺少 packages（或 plugins）数组');
        return;
    }
    if (json.schema !== undefined && json.schema !== 2) {
        warnings.push(`schema=${json.schema}，协议 v2 建议为 2`);
    }
    packages.forEach((pkg, i) => {
        const at = `packages[${i}]`;
        for (const key of ['platform', 'version']) {
            if (!pkg?.[key]) {
                errors.push(`${at} 缺少 ${key}`);
            }
        }
        if (pkg?.file && !pkg.file.endsWith('.js')) {
            warnings.push(`${at}.file 不以 .js 结尾: ${pkg.file}`);
        }
        if (pkg?.sha256 && !/^[0-9a-f]{64}$/i.test(pkg.sha256)) {
            errors.push(`${at}.sha256 不是 64 位十六进制`);
        }
        if (Array.isArray(pkg?.vendors)) {
            pkg.vendors.forEach((v, vi) => {
                if (!v?.id) {
                    errors.push(`${at}.vendors[${vi}] 缺少 id`);
                }
                if (v?.abilities && typeof v.abilities !== 'object') {
                    errors.push(`${at}.vendors[${vi}].abilities 必须是对象`);
                }
            });
        } else {
            warnings.push(`${at} 未声明 vendors（v1 兼容可运行，但 App 无法按平台隐藏入口）`);
        }
    });
    infos.push(`${name}: ${packages.length} 个包`);
}

function looksLikeLx(src) {
    return (
        /globalThis\.lx|(?<![.\w])lx\.on\s*\(|lx\.EVENT_NAMES|lx\.send\s*\(/.test(src) &&
        !/module\.exports\s*=/.test(src)
    );
}

function checkPlugin(src, fileLabel) {
    if (looksLikeLx(src)) {
        checkLxSource(src, fileLabel);
        return;
    }

    const hashFactory = (algorithm) => (input) => {
        const digest = crypto
            .createHash(algorithm)
            .update(typeof input === 'string' ? input : JSON.stringify(input))
            .digest('hex');
        return {
            toString: () => digest,
        };
    };
    const sandbox = {
        CryptoJS: {
            MD5: hashFactory('md5'),
            SHA1: hashFactory('sha1'),
            SHA256: hashFactory('sha256'),
            enc: { Utf8: { stringify: (v) => String(v), parse: (v) => String(v) } },
        },
        module: { exports: {} },
        exports: {},
        require: (name) => {
            try {
                // 用真实依赖（crypto-js / big-integer / axios），避免桩函数把插件编出来又跑不通
                return nodeRequire(name);
            } catch {
                return {};
            }
        },
        console,
        env: {},
        process: { platform: 'android', version: '0.0.0', env: {} },
        URL: globalThis.URL,
        setTimeout,
        clearTimeout,
        fetch: () => Promise.reject(new Error('check:plugin 不联网')),
    };
    sandbox.exports = sandbox.module.exports;
    let exported;
    try {
        vm.runInNewContext(src, sandbox, { timeout: 3000, filename: fileLabel });
        exported = sandbox.module.exports?.default ?? sandbox.module.exports;
    } catch (e) {
        errors.push(`执行失败: ${e.message}`);
        return;
    }
    if (!exported || typeof exported !== 'object') {
        errors.push('没有导出插件对象（需要 module.exports = { ... }）');
        return;
    }

    if (typeof exported.platform !== 'string' || !exported.platform) {
        errors.push('缺少 platform（字符串，唯一标识）');
    } else {
        infos.push(`platform = ${exported.platform}`);
    }
    if (!exported.version) {
        warnings.push('缺少 version，更新判断会退化');
    }
    if (exported.platform === 'local') {
        errors.push('platform 不得使用保留值 "local"');
    }

    const methods = METHOD_NAMES.filter(m => typeof exported[m] === 'function');
    if (!methods.length) {
        errors.push('一个方法都没实现，装进去也是空壳');
    }
    infos.push(`已实现: ${methods.join(', ') || '无'}`);

    if (!methods.includes('getMediaSource')) {
        warnings.push('没有 getMediaSource：只能浏览、不能播放');
    }

    const caps = [
        ['search', '搜索'],
        ['getTopLists', '榜单'],
        // App 运行时调用的是 getPlaylistInfo（methods.ts buildMethods）；
        // 早期校验脚本写了 getMusicSheetInfo，导致「有歌单详情却被报缺失」的假阴性
        ['getPlaylistInfo', '歌单详情'],
        ['getAlbumInfo', '专辑'],
        ['getMusicComments', '评论'],
        ['getMusicMVs', 'MV'],
    ];
    const missing = caps.filter(([k]) => typeof exported[k] !== 'function').map(([, label]) => label);
    if (missing.length) {
        infos.push(`缺能力（App 对应入口不显示）: ${missing.join('/')}`);
    }

    // 歌词搜索是「候选 + 取词」两段式：只给搜索不给取词，用户选中后拿不到词，等于白搜
    if (typeof exported.searchLyric === 'function' && typeof exported.getLyricById !== 'function') {
        errors.push('实现了 searchLyric 却没实现 getLyricById：候选选中后取不到词');
    }
    if (typeof exported.getLyricById === 'function' && typeof exported.searchLyric !== 'function') {
        warnings.push('有 getLyricById 但没有 searchLyric，歌词搜索入口不会出现');
    }

    // 导出必须能返回 { name, format, content }，这里只做签名与存在性检查（不联网、不调真实数据）
    if (typeof exported.exportPlaylist === 'function' && exported.exportPlaylist.length === 0) {
        warnings.push('exportPlaylist 没有声明 (list, format) 参数，App 会按两参调用');
    }

    if (typeof exported.getMusicMVs === 'function' && typeof exported.getVideoUrl !== 'function') {
        errors.push('实现了 getMusicMVs 却没实现 getVideoUrl：MV 列表会点不动');
    }
    if (typeof exported.getVideoUrl === 'function' && typeof exported.getMusicMVs !== 'function') {
        warnings.push('有 getVideoUrl 但没有 getMusicMVs，MV 入口不会出现');
    }

    if (exported.vendors !== undefined) {
        if (!Array.isArray(exported.vendors)) {
            errors.push('vendors 必须是数组');
        } else {
            exported.vendors.forEach((v, i) => {
                if (!v?.id) {
                    errors.push(`vendors[${i}] 缺少 id`);
                }
                if (!v?.abilities || typeof v.abilities !== 'object') {
                    warnings.push(`vendors[${i}] 没写 abilities`);
                }
                const login = v?.abilities?.login;
                if (login && !['qr', 'cookie', 'oauth', 'none'].includes(login)) {
                    errors.push(`vendors[${i}].abilities.login 非法: ${login}`);
                }
            });
            infos.push(`vendors: ${exported.vendors.map(v => v.id).join(', ')}`);
            // 能力声明与实现的一致性：声明 lyric=1 却没有 getLyric，入口会点开报错；
            // 声明 rank=1 却没有 getTopLists，榜单页必空。这里直接拦在推送前。
            const abilityMethod = {
                search: 'search',
                play: 'getMediaSource',
                lyric: 'getLyric',
                comment: 'getMusicComments',
                mv: 'getMusicMVs',
                rank: 'getTopLists',
                sheet: 'getPlaylistInfo',
                album: 'getAlbumInfo',
                artist: 'getArtistImages',
            };
            exported.vendors.forEach((v, i) => {
                Object.entries(v?.abilities || {}).forEach(([key, val]) => {
                    const need = abilityMethod[key];
                    if (!need || val !== 1) return;
                    if (typeof exported[need] !== 'function') {
                        errors.push(`vendors[${i}](${v.id}) 声明 ${key}=1，但插件没有 ${need}()`);
                    }
                });
            });
        }
    } else {
        warnings.push('未声明 vendors（v1 兼容，App 只能按插件级能力显示）');
    }

    const authMethods = ['getAuthStatus', 'loginQrCreate', 'loginQrPoll', 'logout'];
    const qrMethods = ['loginQrCreate', 'loginQrPoll'];
    const hasQrHalf = qrMethods.some(m => typeof exported[m] === 'function');
    // 只有「想走扫码却没给全」才是问题；纯 Cookie 登录（getAuthStatus + logout）是合法形态
    if (hasQrHalf && !authMethods.every(m => typeof exported[m] === 'function')) {
        warnings.push('声明了扫码登录但四方法（getAuthStatus/loginQrCreate/loginQrPoll/logout）不完整');
    }
    infos.push(`文件大小: ${(src.length / 1024).toFixed(1)} KB`);
}

function checkLxSource(src, fileLabel) {
    infos.push('识别为 LX / 落雪事件式源，将由 App 桥接为 lx-<hash> 插件');
    if (!/EVENT_NAMES|'request'|"request"/.test(src)) {
        errors.push('没有注册 request 事件处理（lx.on("request", ...)）');
    }
    if (!/send\s*\(\s*['"]inited/.test(src)) {
        warnings.push('没有发送 inited，App 无法知道该源支持哪些平台/动作');
    }
    if (!/musicUrl/.test(src)) {
        warnings.push('没看到 musicUrl 动作，可能只提供歌词');
    }
    infos.push('限制：只能为带 32 位酷狗 hash 的曲目取链；网易云/QQ 曲目会明确报错');
    infos.push(`文件大小: ${(src.length / 1024).toFixed(1)} KB`);
}

function finish() {
    const log = (tag, list) => {
        list.forEach(it => console.log(`${tag} ${it}`));
    };
    log('✔', infos);
    log('⚠', warnings);
    log('✘', errors);
    if (errors.length) {
        console.error(`\n校验失败：${errors.length} 个 error / ${warnings.length} 个 warning`);
        process.exit(1);
    }
    console.log(`\n校验通过：${warnings.length} 个 warning`);
}
