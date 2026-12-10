/**
 * 酷狗音乐概念版 · 登录 / 签到 / 校验（扩展包 api 层）
 *
 * 全部走概念版接口族（appid=3116 / clientver=11440），签名算法：MD5(盐 + 排序 k=v 串 + body + 盐)。
 * 这里不引第三方库：RSA 用 BigInt 自己算，AES 用项目已有的 crypto-js。
 */
import CryptoJS from 'crypto-js';

import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';

const APPID = 3116;
const CLIENTVER = 11440;
const SALT = 'LnT6xpN3khm36zse0QzvmgTZ3waWdRSA';
/** H5/登录二维码一族用的独立盐（与 App 端签名不同，混用会被判 20006 参数错误） */
const WEB_SALT = 'NVPh5oo715z5DIWAeQlhMDsWXXQV4hwt';
const UA = 'Android15-1070-11083-46-0-DiscoveryDRADProtocol-wifi';
const GATEWAY = 'https://gateway.kugou.com';
const LOGIN_BASE = 'https://loginserviceretry.kugou.com';
const SMS_BASE = 'https://gateway.kugou.com';
const QR_BASE = 'https://login-user.kugou.com';
const SRCAPPID = 2919;

/** 概念版 RSA 公钥（登录 v7 的 pk 字段用这把） */
const LITE_PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQDECi0Np2UR87scwrvTr72L6oO01rBbbBPriSDFPxr3Z5syug0O24QyQO8bg27+0+4kBzTBTBOZ/WWU0WryL1JSXRTXLgFVxtzIY41Pe7lPOgsfTCn5kZcvKhYKJesKnnJDNr5/abvTGf+rHG3YRwsCHcQ08/q6ifSioBszvb3QiwIDAQAB
-----END PUBLIC KEY-----`;

/** 登录手机号用的 AES 固定 key/iv（与概念版客户端一致，服务端按这两把解） */
const T1_KEY = '5e4ef500e9597fe004bd09a46d8add98';
const T1_IV = '04bd09a46d8add98';
const T2_KEY = 'fd14b35e3f81af3817a20ae7adae7020';
const T2_IV = '17a20ae7adae7020';

const store = getOrCreateMMKV('kugou-lite');
const KEY_DEVICE = 'device';

/**
 * 用 XHR 而不是 fetch：Expo 的全局 fetch 依赖 ReadableStream，
 * 在部分 Hermes 运行时里没有这个构造器，一请求就抛
 * "Property 'ReadableStream' doesn't exist"。XHR 在所有 RN 版本都稳。
 */
function httpText(
    url: string,
    options: {
        method?: string;
        headers?: Record<string, string>;
        body?: string;
        timeout?: number;
    } = {},
): Promise<string> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open(options.method || 'GET', url, true);
        xhr.timeout = options.timeout ?? 15000;
        const headerMap = options.headers || {};
        Object.keys(headerMap).forEach(key => {
            xhr.setRequestHeader(key, headerMap[key] || '');
        });
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 400) {
                resolve(xhr.responseText);
            } else {
                reject(new Error(`[kugou] HTTP ${xhr.status}`));
            }
        };
        xhr.onerror = () => reject(new Error('[kugou] 网络请求失败'));
        xhr.ontimeout = () => reject(new Error('[kugou] 请求超时'));
        xhr.send(options.body);
    });
}

const md5 = (text: string) => CryptoJS.MD5(String(text)).toString();
const randomText = (len: number, pool = '0123456789abcdef') => {
    let out = '';
    for (let i = 0; i < len; i += 1) {
        out += pool.charAt(Math.floor(Math.random() * pool.length));
    }
    return out;
};

interface Device {
    guid: string;
    mid: string;
    dfid: string;
    mac: string;
    dev: string;
}

/** 十进制大整数的 mid：md5(guid) 的十六进制按位转十进制（酷狗客户端算法） */
function midOf(guid: string): string {
    const digest = md5(guid);
    let big = BigInt(0);
    for (const char of digest) {
        big = big * BigInt(16) + BigInt(parseInt(char, 16));
    }
    return big.toString();
}

export function device(): Device {
    const saved = getObject<Device>(store, KEY_DEVICE);
    if (saved?.mid && saved?.dfid) {
        return saved;
    }
    const guid = `${randomText(8)}-${randomText(4)}-4${randomText(3)}-a${randomText(3)}-${randomText(12)}`;
    const created: Device = {
        guid,
        mid: midOf(guid),
        dfid: randomText(24, '0123456789abcdefghijklmnopqrstuvwxyz'),
        mac: randomText(12, '0123456789abcdef').toUpperCase(),
        dev: randomText(16, '0123456789abcdef'),
    };
    setObject(store, KEY_DEVICE, created);
    return created;
}

/* ------------------------------ Cookie ------------------------------ */

export interface KugouCookie {
    token: string;
    userid: string;
    vipType?: string;
    vipToken?: string;
    nickname?: string;
    expiresAt?: number;
}

const KEY_COOKIE = 'cookie';

export function readCookie(): KugouCookie | null {
    const saved = getObject<KugouCookie>(store, KEY_COOKIE);
    return saved?.token ? saved : null;
}

export function saveCookie(cookie: KugouCookie): void {
    setObject(store, KEY_COOKIE, cookie);
}

export function clearCookie(): void {
    store.remove(KEY_COOKIE);
}

/** 给插件用的 cookie 串：token; userid; dfid; mid */
export function cookieString(cookie: KugouCookie | null): string {
    if (!cookie?.token) {
        return '';
    }
    const dev = device();
    return `token=${cookie.token}; userid=${cookie.userid}; dfid=${dev.dfid}; mid=${dev.mid}`;
}

/* ------------------------------ 签名 / 请求 ------------------------------ */

const sign = (params: Record<string, unknown>, body: string, salt = SALT) => {
    const text = Object.keys(params)
        .sort()
        .map(key => {
            const value = params[key];
            return `${key}=${
                typeof value === 'object' && value !== null
                    ? JSON.stringify(value)
                    : value
            }`;
        })
        .join('');
    return md5(`${salt}${text}${body}${salt}`);
};

interface RequestOptions {
    /** web：H5 盐签名（二维码、登录页）；缺省 android 盐 */
    signatureType?: 'web' | 'android';
    baseURL?: string;
    method?: 'GET' | 'POST';
    params?: Record<string, unknown>;
    data?: Record<string, unknown>;
    headers?: Record<string, string>;
    withCookie?: boolean;
    skipSignature?: boolean;
}

async function request<T = any>(
    path: string,
    options: RequestOptions = {},
): Promise<T> {
    const dev = device();
    const cookie = readCookie();
    const clienttime = Math.floor(Date.now() / 1000);
    const params: Record<string, unknown> = {
        dfid: dev.dfid,
        mid: dev.mid,
        uuid: '-',
        appid: APPID,
        clientver: CLIENTVER,
        clienttime,
        ...(options.params || {}),
    };
    if (options.withCookie && cookie?.token) {
        params.token = cookie.token;
        params.userid = Number(cookie.userid) || 0;
    }
    const body = options.data ? JSON.stringify(options.data) : '';
    if (!options.skipSignature) {
        params.signature = sign(
            params,
            body,
            options.signatureType === 'web' ? WEB_SALT : SALT,
        );
    }

    const query = Object.keys(params)
        .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
        .join('&');
    // POST 也必须把参数留在 query 上：酷狗服务端校验签名时只认 URL 参数
    const url = `${options.baseURL || GATEWAY}${path}?${query}`;

    const headers: Record<string, string> = {
        'User-Agent': UA,
        dfid: dev.dfid,
        mid: dev.mid,
        clienttime: String(clienttime),
        'Content-Type': 'application/json',
        ...(options.headers || {}),
    };
    if (options.withCookie && cookie?.token) {
        headers.Cookie = `token=${cookie.token}; userid=${cookie.userid || 0}`;
    }

    const text = await httpText(url, {
        method: options.method || 'GET',
        headers,
        body: body || undefined,
    });
    let data: any;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error(`[kugou] ${path} 返回非 JSON`);
    }
    return data;
}

/* ------------------------------ 扫码登录 ------------------------------ */

export async function qrCreate(): Promise<{
    key: string;
    content: string;
}> {
    const data = await request<{
        data?: { qrcode?: string };
        error_code?: number;
        error_msg?: string;
    }>('/v2/qrcode', {
        baseURL: QR_BASE,
        signatureType: 'web',
        params: {
            appid: 1001,
            type: 1,
            plat: 4,
            qrcode_txt: `https://h5.kugou.com/apps/loginQRCode/html/index.html?appid=${APPID}&`,
            srcappid: SRCAPPID,
        },
    });
    const key = data?.data?.qrcode;
    if (!key) {
        throw new Error(
            data?.error_code
                ? `[kugou] 二维码获取失败(${data.error_code})`
                : '[kugou] 二维码获取失败',
        );
    }
    return {
        key,
        content: `https://h5.kugou.com/apps/loginQRCode/html/index.html?qrcode=${key}`,
    };
}

export interface QrState {
    status: number;
    token?: string;
    userid?: string;
}

/** 扫码状态：0 过期 / 1 待扫 / 2 待确认 / 4 成功（带 token、userid） */
export async function qrPoll(key: string): Promise<QrState> {
    const dev = device();
    const data = await request<{
        data?: { status?: number; token?: string; userid?: number | string };
    }>('/v2/get_userinfo_qrcode', {
        baseURL: QR_BASE,
        signatureType: 'web',
        params: {
            plat: 4,
            appid: 1001,
            srcappid: SRCAPPID,
            qrcode: key,
            dev: dev.dev,
        },
    });
    const d = data?.data || {};
    return {
        status: Number(d.status) || 0,
        token: d.token,
        userid: d.userid === undefined ? undefined : String(d.userid),
    };
}

/* ------------------------------ 微信扫码登录 ------------------------------ */

/** 概念版在微信开放平台的 appid/secret（服务端只做换 token，不落用户数据） */
const WX_APPID = 'wx72b795aca60ad321';
const WX_SECRET = '33e486041e5e25729a4e3d2da7502f9a';
const WX_API = 'https://api.weixin.qq.com';
const WX_OPEN = 'https://open.weixin.qq.com';

export interface WxQr {
    uuid: string;
    content: string;
}

/** 生成微信扫码二维码：公众号 ticket → qrconnect uuid */
export async function wxQrCreate(): Promise<WxQr> {
    const tokenText = await httpText(
        `${WX_API}/cgi-bin/token?grant_type=client_credential&appid=${WX_APPID}&secret=${WX_SECRET}`,
    );
    const tokenData = JSON.parse(tokenText);
    if (!tokenData?.access_token) {
        throw new Error(tokenData?.errmsg || '[kugou] 微信登录初始化失败');
    }
    const ticketText = await httpText(
        `${WX_API}/cgi-bin/ticket/getticket?access_token=${tokenData.access_token}&type=2`,
    );
    const ticketData = JSON.parse(ticketText);
    if (ticketData?.errcode !== 0 || !ticketData?.ticket) {
        throw new Error(ticketData?.errmsg || '[kugou] 微信票据获取失败');
    }
    const timestamp = Date.now();
    const noncestr = md5(randomText(16));
    const signature = CryptoJS.SHA1(
        `appid=${WX_APPID}&noncestr=${noncestr}&sdk_ticket=${ticketData.ticket}&timestamp=${timestamp}`,
    ).toString();
    const connectText = await httpText(
        `${WX_OPEN}/connect/sdk/qrconnect?appid=${WX_APPID}&noncestr=${noncestr}&timestamp=${timestamp}&scope=snsapi_userinfo&signature=${signature}`,
    );
    const connect = JSON.parse(connectText);
    if (connect?.errcode !== 0 || !connect?.uuid) {
        throw new Error(connect?.errmsg || '[kugou] 微信二维码生成失败');
    }
    return {
        uuid: connect.uuid,
        content: `${WX_OPEN}/connect/confirm?uuid=${connect.uuid}`,
    };
}

export interface WxState {
    /** 408 等待扫码 / 404 已扫待确认 / 405 已确认（带 wxCode）/ 402 过期 */
    code: number;
    wxCode?: string;
}

/** 长轮询扫码状态（微信侧约 25 秒一次返回） */
export async function wxQrPoll(uuid: string): Promise<WxState> {
    const text = await httpText(
        `https://long.open.weixin.qq.com/connect/l/qrconnect?f=json&uuid=${uuid}`,
        { timeout: 30000 },
    );
    let data: any;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error('[kugou] 微信扫码状态解析失败');
    }
    return {
        code: Number(data?.wx_errcode) || 0,
        wxCode: data?.wx_code || '',
    };
}

/** 用微信授权 code 换酷狗登录态（/v6/login_by_openplat） */
export async function wxLogin(code: string): Promise<LoginResult> {
    const dev = device();
    const oauthText = await httpText(
        `${WX_API}/sns/oauth2/access_token?appid=${WX_APPID}&secret=${WX_SECRET}&code=${encodeURIComponent(code)}&grant_type=authorization_code`,
    );
    const oauth = JSON.parse(oauthText);
    if (!oauth?.access_token || !oauth?.openid) {
        throw new Error(oauth?.errmsg || '[kugou] 微信授权失败');
    }
    const dateTime = Date.now();
    const randomKey = randomText(16, '0123456789abcdef');
    const aesKey = md5(randomKey);
    const paramsHex = aesEncrypt(
        JSON.stringify({ access_token: oauth.access_token }),
        aesKey,
        aesKey.slice(16),
    );
    const pk = rsaEncryptPKCS1(
        JSON.stringify({ clienttime_ms: dateTime, key: randomKey }),
        LITE_PUBLIC_KEY,
    ).toUpperCase();
    const t1 = aesEncrypt(`|${dateTime}`, T1_KEY, T1_IV);
    const t2 = aesEncrypt(
        `${dev.guid}|0f607264fc6318a92b9e13c65db7cd3c|${dev.mac}|${dev.dev}|${dateTime}`,
        T2_KEY,
        T2_IV,
    );
    const data = {
        dev: dev.dev,
        force_login: 1,
        partnerid: 36,
        clienttime_ms: dateTime,
        t1,
        t2,
        t3: 'MCwwLDAsMCwwLDAsMCwwLDA=',
        openid: oauth.openid,
        params: paramsHex,
        pk,
    };
    const body = JSON.stringify(data);
    const params: Record<string, unknown> = {
        appid: APPID,
        clientver: CLIENTVER,
        clienttime: Math.floor(dateTime / 1000),
        dfid: dev.dfid,
        mid: dev.mid,
        uuid: '-',
    };
    params.signature = sign(params, body);
    const query = Object.keys(params)
        .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(params[key]))}`)
        .join('&');
    // 直连 login.user.kugou.com 的证书只覆盖 *.kugou.com（多级域名不匹配），统一从 gateway 转发
    const text = await httpText(
        `${GATEWAY}/v6/login_by_openplat?${query}`,
        {
            method: 'POST',
            headers: {
                'User-Agent': UA,
                'Content-Type': 'application/json',
                'x-router': 'login.user.kugou.com',
            },
            body,
        },
    );
    const result: any = JSON.parse(text);
    if (!result || result.status !== 1) {
        throw new Error(result?.error_msg || result?.error || '[kugou] 微信登录失败');
    }
    const info = result.data || {};
    let token = info.token || '';
    if (info.secu_params) {
        try {
            const decoded = aesDecrypt(info.secu_params, randomKey);
            const parsed = JSON.parse(decoded);
            token = parsed.token || token;
            if (parsed.userid) {
                info.userid = parsed.userid;
            }
        } catch {
            // 解不开就用明文 token
        }
    }
    if (!token) {
        throw new Error('[kugou] 微信登录没有返回 token');
    }
    return {
        token,
        userid: String(info.userid || 0),
        vipType: String(info.vip_type || 0),
        vipToken: info.vip_token || '',
    };
}

/* ------------------------------ 手机号登录 ------------------------------ */

export async function sendSmsCode(mobile: string): Promise<void> {
    const data = await request<{
        status?: number;
        error_msg?: string;
        error_code?: number;
    }>('/v7/send_mobile_code', {
        baseURL: SMS_BASE,
        method: 'POST',
        headers: { 'x-router': 'login.user.kugou.com' },
        data: { businessid: 5, mobile, plat: 3 },
    });
    if (data?.status !== undefined && data.status !== 1) {
        if (data.error_code === 20028) {
            throw new Error('酷狗要求先完成安全验证，请先用「扫码登录」');
        }
        throw new Error(data.error_msg || '[kugou] 验证码发送失败');
    }
}

/** AES-CBC/PKCS7，key/iv 直接当 utf8 用（与客户端一致） */
function aesEncrypt(plain: string, key: string, iv: string): string {
    const encrypted = CryptoJS.AES.encrypt(plain, CryptoJS.enc.Utf8.parse(key), {
        iv: CryptoJS.enc.Utf8.parse(iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
    });
    return CryptoJS.enc.Hex.stringify(encrypted.ciphertext);
}

function aesDecrypt(cipherHex: string, key: string): string {
    const keyText = md5(key).slice(0, 32);
    const params = CryptoJS.lib.CipherParams.create({
        ciphertext: CryptoJS.enc.Hex.parse(cipherHex),
    });
    const decrypted = CryptoJS.AES.decrypt(params, CryptoJS.enc.Utf8.parse(keyText), {
        iv: CryptoJS.enc.Utf8.parse(keyText.slice(16)),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
    });
    return decrypted.toString(CryptoJS.enc.Utf8);
}

/* --------- 最小 RSA（PKCS#1 v1.5），避免为一次登录引 node-forge --------- */

function pemToDer(pem: string): number[] {
    const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    const base64 = body;
    const alphabet =
        'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const bytes: number[] = [];
    let buffer = 0;
    let bits = 0;
    for (const char of base64) {
        if (char === '=') {
            break;
        }
        const value = alphabet.indexOf(char);
        if (value < 0) {
            continue;
        }
        buffer = (buffer << 6) | value;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 0xff);
        }
    }
    return bytes;
}

interface DerNode {
    tag: number;
    start: number;
    headerLength: number;
    length: number;
}

function parseDer(bytes: number[], offset = 0): DerNode {
    const tag = bytes[offset] ?? 0;
    let index = offset + 1;
    let length = bytes[index] ?? 0;
    index += 1;
    if (length & 0x80) {
        const count = length & 0x7f;
        length = 0;
        for (let i = 0; i < count; i += 1) {
            length = (length << 8) | (bytes[index] ?? 0);
            index += 1;
        }
    }
    return { tag, start: index, headerLength: index - offset, length };
}

function rsaPublicKey(pem: string): { n: bigint; e: bigint } {
    const der = pemToDer(pem);
    const outer = parseDer(der, 0);
    // SEQUENCE { SEQUENCE { OID, NULL }, BIT STRING { SEQUENCE { INTEGER n, INTEGER e } } }
    const algorithm = parseDer(der, outer.start);
    const bitString = parseDer(der, algorithm.start + algorithm.length);
    const rsaSeq = parseDer(der, bitString.start + 1);
    const modulus = parseDer(der, rsaSeq.start);
    const exponent = parseDer(der, modulus.start + modulus.length);

    const toBigInt = (node: DerNode) => {
        let value = BigInt(0);
        for (let i = 0; i < node.length; i += 1) {
            value = (value << BigInt(8)) | BigInt(der[node.start + i] ?? 0);
        }
        return value;
    };
    return { n: toBigInt(modulus), e: toBigInt(exponent) };
}

function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
    let result = BigInt(1);
    let value = base % modulus;
    let exp = exponent;
    while (exp > BigInt(0)) {
        if (exp & BigInt(1)) {
            result = (result * value) % modulus;
        }
        value = (value * value) % modulus;
        exp >>= BigInt(1);
    }
    return result;
}

/** PKCS#1 v1.5 填充后做 raw RSA，输出定长大写 hex */
function rsaEncryptPKCS1(plain: string, pem: string): string {
    const key = rsaPublicKey(pem);
    const keyBytes = Math.ceil(key.n.toString(2).length / 8);
    const data: number[] = [];
    for (const char of plain) {
        const code = char.codePointAt(0) as number;
        if (code < 0x80) {
            data.push(code);
        } else if (code < 0x800) {
            data.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
        } else {
            data.push(
                0xe0 | (code >> 12),
                0x80 | ((code >> 6) & 0x3f),
                0x80 | (code & 0x3f),
            );
        }
    }
    const paddingLength = keyBytes - data.length - 3;
    const padded: number[] = [0x00, 0x02];
    for (let i = 0; i < paddingLength; i += 1) {
        let byte = 0;
        while (byte === 0) {
            byte = Math.floor(Math.random() * 256);
        }
        padded.push(byte);
    }
    padded.push(0x00, ...data);

    let block = BigInt(0);
    for (const byte of padded) {
        block = (block << BigInt(8)) | BigInt(byte);
    }
    const encrypted = modPow(block, key.e, key.n);
    return encrypted.toString(16).padStart(keyBytes * 2, '0').toUpperCase();
}

export interface LoginResult {
    token: string;
    userid: string;
    vipType?: string;
    vipToken?: string;
}

export async function loginBySms(
    mobile: string,
    code: string,
): Promise<LoginResult> {
    const dev = device();
    const dateTime = Date.now();
    // 随机 16 位 key，密钥取其 md5（32 位），iv 取密钥后 16 位，与客户端一致
    const randomKey = randomText(16, '0123456789abcdef');
    const aesKey = md5(randomKey);
    const paramsHex = aesEncrypt(
        JSON.stringify({ mobile, code }),
        aesKey,
        aesKey.slice(16),
    );
    const maskedMobile = `${mobile.slice(0, 2)}*****${mobile.slice(10, 11)}`;
    const t1 = aesEncrypt(`|${dateTime}`, T1_KEY, T1_IV);
    const t2 = aesEncrypt(
        `${dev.guid}|0f607264fc6318a92b9e13c65db7cd3c|${dev.mac}|${dev.dev}|${dateTime}`,
        T2_KEY,
        T2_IV,
    );
    const pk = rsaEncryptPKCS1(
        JSON.stringify({ clienttime_ms: dateTime, key: randomKey }),
        LITE_PUBLIC_KEY,
    );
    const data = {
        plat: 1,
        support_multi: 1,
        t1,
        t2,
        clienttime_ms: dateTime,
        mobile: maskedMobile,
        key: md5(`${APPID}${SALT}${CLIENTVER}${dateTime}`),
        pk,
        params: paramsHex,
        dfid: dev.dfid,
        dev: dev.dev,
        gitversion: '5f0b7c4',
    };
    const body = JSON.stringify(data);
    const signatureParams: Record<string, unknown> = {
        appid: APPID,
        clientver: CLIENTVER,
        clienttime: Math.floor(dateTime / 1000),
        dfid: dev.dfid,
        mid: dev.mid,
        uuid: '-',
        signature: sign(
            {
                appid: APPID,
                clientver: CLIENTVER,
                clienttime: Math.floor(dateTime / 1000),
                dfid: dev.dfid,
                mid: dev.mid,
                uuid: '-',
            },
            body,
        ),
    };
    const query = Object.keys(signatureParams)
        .map(
            key =>
                `${encodeURIComponent(key)}=${encodeURIComponent(
                    String(signatureParams[key]),
                )}`,
        )
        .join('&');

    const text = await httpText(
        `${LOGIN_BASE}/v7/login_by_verifycode?${query}`,
        {
            method: 'POST',
            headers: {
                'User-Agent': 'Android16-1070-11440-130-0-LOGIN-wifi',
                'Content-Type': 'application/json',
                'support-calm': '1',
            },
            body,
        },
    );
    const result: any = JSON.parse(text);
    if (!result || result.status !== 1) {
        throw new Error(
            result?.error_msg || result?.error || '[kugou] 手机号登录失败',
        );
    }
    const info = result.data || {};
    let token = info.token || '';
    if (info.secu_params) {
        try {
            const decoded = aesDecrypt(info.secu_params, randomKey);
            const parsed = JSON.parse(decoded);
            token = parsed.token || token;
            if (parsed.userid) {
                info.userid = parsed.userid;
            }
        } catch {
            // secu_params 解不开就用明文 token
        }
    }
    if (!token) {
        throw new Error('[kugou] 登录返回里没有 token');
    }
    return {
        token,
        userid: String(info.userid || 0),
        vipType: String(info.vip_type || 0),
        vipToken: info.vip_token || '',
    };
}

/* ------------------------------ 登录态 / VIP / 签到 ------------------------------ */

export interface AccountInfo {
    userid: string;
    nickname: string;
    vipType: number;
    vipEndTime: number;
}

export async function fetchAccount(): Promise<AccountInfo | null> {
    const data = await request<{
        status?: number;
        data?: {
            nickname?: string;
            userid?: number | string;
            vip_type?: number;
            vip_end_time?: number;
            info?: { nickname?: string };
        };
    }>('/v1/user/detail', {
        withCookie: true,
        params: { plat: 1 },
        headers: { 'x-router': 'kugou.com' },
    });
    if (data?.status !== 1 || !data?.data) {
        return null;
    }
    return {
        userid: String(data.data.userid || 0),
        nickname: data.data.nickname || data.data.info?.nickname || '',
        vipType: Number(data.data.vip_type || 0),
        vipEndTime: Number(data.data.vip_end_time || 0),
    };
}

/** 登录态刷新：/login/token 延长有效期 */
export async function refreshLogin(): Promise<boolean> {
    const cookie = readCookie();
    if (!cookie?.token) {
        return false;
    }
    const data = await request<{ status?: number; data?: { token?: string } }>(
        '/login/token',
        {
            baseURL: LOGIN_BASE,
            withCookie: true,
            params: { token: cookie.token, userid: Number(cookie.userid) || 0 },
            skipSignature: false,
        },
    );
    if (data?.status === 1 && data?.data?.token) {
        saveCookie({
            ...cookie,
            token: data.data.token,
            expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
        });
        return true;
    }
    return false;
}

/** 取链自检：真能拿到播放地址才算登录有效 */
export async function selfCheck(hash = 'B3A52A7A958BF0AED0EBFBA2E9A818B7'): Promise<boolean> {
    try {
        const cookie = readCookie();
        if (!cookie?.token) {
            return false;
        }
        const data = await request<{ url?: string | string[]; errcode?: number }>(
            '/v5/url',
            {
                baseURL: 'https://trackercdn.kugou.com',
                params: {
                    album_id: 0,
                    area_code: 1,
                    hash,
                    ssa_flag: 'is_fromtrack',
                    version: 11430,
                    page_id: 967177915,
                    quality: 128,
                    album_audio_id: 0,
                    behavior: 'play',
                    pid: 411,
                    cmd: 26,
                    pidversion: 3001,
                    IsFreePart: 0,
                    ppage_id: '356753938,823673182,967485191',
                    cdnBackup: 1,
                    module: '',
                    clientver: 11430,
                },
                withCookie: true,
                headers: { 'x-router': 'trackercdn.kugou.com' },
            },
        );
        const url = Array.isArray(data?.url) ? data?.url[0] : data?.url;
        return Boolean(url);
    } catch {
        return false;
    }
}

/** 登录态健康检查：返回剩余天数（-1 表示未知），并在临期时尝试续期 */
export async function cookieHealth(): Promise<{
    valid: boolean;
    daysLeft: number;
}> {
    const cookie = readCookie();
    if (!cookie?.token) {
        return { valid: false, daysLeft: -1 };
    }
    const expiresAt = cookie.expiresAt;
    let daysLeft = -1;
    if (typeof expiresAt === 'number' && expiresAt > 0) {
        daysLeft = Math.floor((expiresAt - Date.now()) / 86400000);
    }
    if (daysLeft >= 0 && daysLeft <= 7) {
        await refreshLogin().catch(() => false);
    }
    const valid = await selfCheck().catch(() => false);
    return { valid, daysLeft };
}

interface CheckInRecord {
    date: string;
    ok: boolean;
    message: string;
    at: number;
}

const KEY_CHECKIN = 'checkin';
const KEY_VIP_CLAIM = 'vipClaim';

export function lastCheckIn(): CheckInRecord | null {
    return getObject<CheckInRecord>(store, KEY_CHECKIN) ?? null;
}

const beijingDate = () => {
    const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(now.getUTCDate()).padStart(2, '0')}`;
};

/** 每日签到（领当天 VIP 时长）+ 听歌升级奖励；同一天只跑一次，可手动补签 */
export async function dailyCheckIn(force = false): Promise<CheckInRecord> {
    const cookie = readCookie();
    if (!cookie?.token) {
        throw new Error('[kugou] 未登录');
    }
    const today = beijingDate();
    const last = lastCheckIn();
    if (!force && last?.date === today && last.ok) {
        return last;
    }

    const messages: string[] = [];
    let ok = false;

    try {
        const data = await request<{ status?: number; error_msg?: string; data?: unknown }>(
            '/youth/v1/recharge/receive_vip_listen_song',
            {
                method: 'POST',
                withCookie: true,
                params: { source_id: 90139, receive_day: today },
                data: { source_id: 90139, receive_day: today },
                headers: { 'content-type': 'application/x-www-form-urlencoded' },
            },
        );
        if (data?.status === 1) {
            ok = true;
            messages.push('签到成功');
        } else {
            messages.push(data?.error_msg || '签到失败');
        }
    } catch (error) {
        messages.push((error as Error).message);
    }

    try {
        const data = await request<{ status?: number; error_msg?: string }>(
            '/youth/v1/listen_song/upgrade_vip_reward',
            {
                method: 'POST',
                withCookie: true,
                params: { kugouid: Number(cookie.userid) || 0, ad_type: 1 },
                data: { kugouid: Number(cookie.userid) || 0, ad_type: 1 },
            },
        );
        if (data?.status === 1) {
            messages.push('VIP 时长已领取');
        }
    } catch {
        // 第二项失败不影响签到结论
    }

    const record: CheckInRecord = {
        date: today,
        ok,
        message: messages.join(' · '),
        at: Date.now(),
    };
    setObject(store, KEY_CHECKIN, record);
    setObject(store, KEY_VIP_CLAIM, { date: today, at: Date.now() });
    return record;
}

export const EXTENSION_PLATFORM = 'kugou-lite';
export const EXTENSION_SOURCE_URLS = [
    'https://cdn.jsdelivr.net/gh/oynana8023/FreeTune-pro@main/plugins/kugou-lite.js',
    'https://raw.githubusercontent.com/oynana8023/FreeTune-pro/main/plugins/kugou-lite.js',
];
