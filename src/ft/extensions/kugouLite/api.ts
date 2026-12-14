/**
 * 酷狗概念版 · 本地登录态存储（扩展包 api 层）
 *
 * **这里只剩「存 token」这件事。**
 *
 * 曾经这个文件有 900 多行：完整的酷狗签名、二维码登录、微信登录、签到、取链自检，
 * 与插件里的实现平行存在。两套设备号、两套签名、两套错误码，结果就是
 * 「App 显示已登录、插件却说没收到」「同一条 51002 一会儿怪插件一会儿怪 App」，
 * 排查时根本分不清是谁的问题。
 *
 * 现在所有网络请求都归插件（夏风Pro）单点负责，App 只做两件本地事：
 *   1. 把插件给的 {token, userid, dfid, mid} 存下来（dfid/mid 必须一起存，token 绑设备）；
 *   2. 下次启动把它拼成 cookie 串推回插件。
 *
 * 没有插件就登录不了——这是有意的：宁可明确要用户装插件，也不留一份会走偏的半成品。
 */
import { getObject, getOrCreateMMKV, setObject } from '@/infra/storage';

const store = getOrCreateMMKV('kugou-lite');
const KEY_COOKIE = 'cookie';
const KEY_CHECKIN = 'checkin';

export const EXTENSION_PLATFORM = 'kugou-lite';

/**
 * 同一个酷狗概念版音源可能以不同 platform 名出现：
 * 官方便捷包叫 kugou-lite，用户自己仓库里那份清单叫 kg-lite。
 * 只认前者会让账号页在他装了后者时整块消失——所以按别名集合判定。
 */
export const EXTENSION_PLATFORM_ALIASES = ['kugou-lite', 'kg-lite'] as const;

export interface KugouCookie {
    token: string;
    userid: string;
    /** 登录时使用的设备号：token 与设备绑定，必须原样保存并重新推给插件 */
    dfid?: string;
    mid?: string;
    vipType?: string;
    vipToken?: string;
    nickname?: string;
    expiresAt?: number;
}

export function readCookie(): KugouCookie | null {
    const saved = getObject<KugouCookie>(store, KEY_COOKIE);
    return saved?.token ? saved : null;
}

export function saveCookie(cookie: KugouCookie): void {
    setObject(store, KEY_COOKIE, cookie);
}

export function clearCookie(): void {
    store.remove(KEY_COOKIE);
    store.remove(KEY_CHECKIN);
}

/**
 * 给插件用的 cookie 串：token; userid; dfid; mid
 *
 * dfid/mid 优先取「登录时那套」：酷狗会校验 token 与设备号是否配套，
 * 用本机号去顶登录号会让每次请求都被判 51002（看起来像「登录态没同步」）。
 * 老插件没回传设备号时留空，由插件用自己的固定设备号兜底。
 */
export function cookieString(cookie: KugouCookie | null): string {
    if (!cookie?.token) {
        return '';
    }
    const parts = [`token=${cookie.token}`, `userid=${cookie.userid}`];
    if (cookie.dfid) {
        parts.push(`dfid=${cookie.dfid}`);
    }
    if (cookie.mid) {
        parts.push(`mid=${cookie.mid}`);
    }
    return parts.join('; ');
}

/* ------------------------------ 账号 / 签到展示类型 ------------------------------ */

export interface AccountInfo {
    userid: string;
    nickname: string;
    avatar?: string;
    vipType: number;
    vipEndTime: number;
}

export interface LoginResult {
    token: string;
    userid: string;
    dfid?: string;
    mid?: string;
    vipType?: string;
    vipToken?: string;
}

export interface WxQr {
    uuid: string;
    content: string;
}

export interface WxState {
    code: number;
    wxCode?: string;
}

export interface CheckInRecord {
    date: string;
    ok: boolean;
    message: string;
    at: number;
}

export function lastCheckIn(): CheckInRecord | null {
    return getObject<CheckInRecord>(store, KEY_CHECKIN) ?? null;
}

export function saveCheckIn(record: CheckInRecord): void {
    setObject(store, KEY_CHECKIN, record);
}
