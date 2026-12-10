/** 用户须知同意状态（本地存储；版本变更需重新确认） */
import { getOrCreateMMKV } from '@/infra/storage';

/** 条款实质更新时改这个版本号，老用户会重新看到须知 */
export const CONSENT_VERSION = '2026-12-11-v1';

const KEY_VERSION = 'legal.consentVersion';

const store = () => getOrCreateMMKV('legal');

export function hasConsented(): boolean {
    try {
        return store().getString(KEY_VERSION) === CONSENT_VERSION;
    } catch {
        return false;
    }
}

export function acceptConsent(): void {
    try {
        store().set(KEY_VERSION, CONSENT_VERSION);
    } catch {
        // 存储不可用时下次启动再要求确认
    }
}

/** 拒绝：不写任何标记，直接不放行 */
export function declineConsent(): void {
    try {
        store().remove(KEY_VERSION);
    } catch {
        // ignore
    }
}
