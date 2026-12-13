/**
 * 登录提醒收敛（每日最多一次）
 *
 * 真机反馈：没登录时提示太多——启动校验一次、取源失败一次、每次点歌又各弹一次，
 * 一天下来全是同一句话。这里统一成一个入口：
 * - 同一天最多弹一次
 * - 弹窗给两条路：去登录 / 今日不再提醒（当天内不再出现任何登录提示）
 * - 没有登录也不影响播放（多数歌不需要登录就能取链），所以提示是「可选动作」，不是拦截
 */
import { showDialog } from '@ft/components/dialogs/useDialog';

import { getOrCreateMMKV, getObject, setObject } from '@/infra/storage';

const STORE_ID = 'Cache.LoginNotice';
const SNOOZE_KEY = 'snoozeDay';

/** 本地日期（UTC+8 用户的「今天」应跟随设备本地时区，不能按 UTC 算） */
function todayKey(): string {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
}

/**
 * 弹一次登录提醒（当天最多一次）。返回是否真的弹了。
 * 调用方只管「我发现用户可能没登录」，去不去账号页由用户在弹窗里决定。
 */
export function showLoginNoticeOnce(opts: {
    title: string;
    body: string;
    goText: string;
    snoozeText: string;
    onGo: () => void;
}): boolean {
    if (loginNoticeSnoozed()) {
        return false;
    }
    snoozeLoginNoticeToday();
    showDialog('SimpleDialog', {
        title: opts.title,
        content: opts.body,
        okText: opts.goText,
        cancelText: opts.snoozeText,
        onOk: () => opts.onGo(),
        // 取消 = 今日不再提醒：静默已在上面记下，这里不需要额外动作
    });
    return true;
}

/** 今天是否已经选择过「今日不再提醒」 */
export function loginNoticeSnoozed(): boolean {
    try {
        return getObject<string>(getOrCreateMMKV(STORE_ID), SNOOZE_KEY) === todayKey();
    } catch {
        return false;
    }
}

/** 记下「今日不再提醒」：按本地日期存，明天自动恢复 */
export function snoozeLoginNoticeToday(): void {
    try {
        setObject(getOrCreateMMKV(STORE_ID), SNOOZE_KEY, todayKey());
    } catch {
        // 存储失败按未静默处理：少记一次提醒，不影响播放
    }
}
