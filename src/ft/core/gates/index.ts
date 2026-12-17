/**
 * 闸门（Gate）：把「缺一个条件才能继续」统一成一组弹窗 + 直达动作。
 *
 * 用户只做一次点击：弹窗说明为什么 → 点主按钮 → App 直接把他送到那个开关/入口面前。
 * 能弹系统框的直接弹，能进 App 页面的直接 navigate，跳不动的由弹窗给出说明。
 *
 * 覆盖三类：
 *   系统权限（通知 / 电池优化 / 存储 / 悬浮窗）
 *   App 内前置条件（插件未装 / 仅 Wi-Fi 拉源）
 * 新增一种缺条件 = 这里加一条，不写第二套 UI。
 */
import { navigateTo, ROUTE_PATH } from '@ft/router';
import { atom } from 'jotai';
import { Linking, Platform } from 'react-native';
import {
    RESULTS,
    check,
    openSettings,
    request,
} from 'react-native-permissions';

import { getPlugins } from '@/core/plugin';
import { checkStorageReadAccess } from '@/infra/permission';
import systemGates from '@/infra/systemGates';
import { atomStore } from '@/utils/atomStore';

import { getOrCreateGateStore } from './store';

import type { ILanguageData } from '@ft/types/core/i18n';

export type GateId =
    | 'battery'
    | 'notification'
    | 'plugin'
    | 'storage'
    | 'overlay'
    | 'cellular';

export type GateStatus = 'ok' | 'missing';

export interface GateSpec {
    id: GateId;
    titleKey: keyof ILanguageData;
    descKey: keyof ILanguageData;
    actionKey: keyof ILanguageData;
    /** 执行直达动作；false = 没送出去，UI 侧给兜底提示 */
    run: () => Promise<boolean>;
}

/** 通知运行时权限（react-native-permissions 5.x 未导出该常量，直接用系统权限名） */
const POST_NOTIFICATIONS_PERMISSION =
    'android.permission.POST_NOTIFICATIONS' as never;

const isAndroid = Platform.OS === 'android';
const sdk = isAndroid ? Number(Platform.Version) : 0;

export async function notificationStatus(): Promise<GateStatus> {
    if (!isAndroid) {
        return 'ok';
    }
    // 33+ 看运行时权限；<33 权限默认给，但「用户把通知整个关掉」仍会失效
    if (sdk >= 33) {
        const res = await check(POST_NOTIFICATIONS_PERMISSION);
        if (res !== RESULTS.GRANTED) {
            return 'missing';
        }
    }
    try {
        // 应用级总开关被关、或「播放控制」渠道被单独关成静音，都会让锁屏/通知栏没有控制条
        const appEnabled = await systemGates.areNotificationsEnabled();
        if (!appEnabled) {
            return 'missing';
        }
        const channelEnabled = await systemGates.isPlaybackChannelEnabled();
        return channelEnabled ? 'ok' : 'missing';
    } catch {
        return 'ok';
    }
}

/** 本应用通知设置深链（权限已被永久拒绝时唯一的落地方式） */
async function openNotificationSettings(): Promise<boolean> {
    try {
        await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [
            {
                key: 'android.provider.extra.APP_PACKAGE',
                value: 'com.freetune.player',
            },
        ]);
        return true;
    } catch {
        try {
            await openSettings();
            return true;
        } catch {
            return false;
        }
    }
}

export const GATES: Record<GateId, GateSpec> = {
    battery: {
        id: 'battery',
        titleKey: 'gate.battery.title',
        descKey: 'gate.battery.desc',
        actionKey: 'gate.battery.action',
        run: async () => {
            try {
                await systemGates.requestIgnoreBatteryOptimizations();
                return true;
            } catch {
                return false;
            }
        },
    },
    notification: {
        id: 'notification',
        titleKey: 'gate.notification.title',
        descKey: 'gate.notification.desc',
        actionKey: 'gate.notification.action',
        run: async () => {
            if (!isAndroid || sdk < 33) {
                return openNotificationSettings();
            }
            const res = await request(POST_NOTIFICATIONS_PERMISSION);
            if (res === RESULTS.GRANTED) {
                return true;
            }
            return openNotificationSettings();
        },
    },
    plugin: {
        id: 'plugin',
        titleKey: 'gate.plugin.title',
        descKey: 'gate.plugin.desc',
        actionKey: 'gate.plugin.action',
        run: async () => {
            navigateTo(ROUTE_PATH.SETTING, { type: 'plugin' } as never);
            return true;
        },
    },
    storage: {
        id: 'storage',
        titleKey: 'gate.storage.title',
        descKey: 'gate.storage.desc',
        actionKey: 'gate.storage.action',
        run: async () => {
            try {
                await systemGates.requestAllFilesAccess();
                return true;
            } catch {
                return false;
            }
        },
    },
    overlay: {
        id: 'overlay',
        titleKey: 'gate.overlay.title',
        descKey: 'gate.overlay.desc',
        actionKey: 'gate.overlay.action',
        run: async () => {
            try {
                await systemGates.openOverlaySettings();
                return true;
            } catch {
                return false;
            }
        },
    },
    cellular: {
        id: 'cellular',
        titleKey: 'gate.cellular.title',
        descKey: 'gate.cellular.desc',
        actionKey: 'gate.cellular.action',
        run: async () => {
            navigateTo(ROUTE_PATH.SETTING, {
                type: 'basic',
                anchor: 'basic.useCelluarNetworkPlay',
            } as never);
            return true;
        },
    },
};

/** 探测某个条件现在是否满足；探测失败一律当满足，绝不因探测炸掉主流程 */
export async function probeGate(id: GateId): Promise<GateStatus> {
    try {
        switch (id) {
            case 'notification':
                return await notificationStatus();
            case 'battery': {
                if (!isAndroid || sdk < 23) {
                    return 'ok';
                }
                const ignoring =
                    await systemGates.isIgnoringBatteryOptimizations();
                return ignoring ? 'ok' : 'missing';
            }
            case 'plugin':
                return getPlugins().size > 0 ? 'ok' : 'missing';
            case 'storage':
                return (await checkStorageReadAccess()) === 'granted'
                    ? 'ok'
                    : 'missing';
            case 'overlay': {
                if (!isAndroid || sdk < 23) {
                    return 'ok';
                }
                const can = await systemGates.canDrawOverlays();
                return can ? 'ok' : 'missing';
            }
            default:
                return 'ok';
        }
    } catch {
        return 'ok';
    }
}

// ───────────────────────────── 弹窗状态 ───────────────────────────────────

export interface GateState {
    id: GateId;
    /** 触发来源（只用于日志与频控去重，例如 'startup' / 'firstPlay' / 'localMusic'） */
    trigger: string;
}

export const gateStateAtom = atom<GateState | null>(null);

/** 同一条闸门在 24h 内只自动弹一次，避免刷屏（设置页手动点不受限） */
const PROMPT_TTL_MS = 24 * 60 * 60 * 1000;

export async function openGate(
    id: GateId,
    trigger: string,
    opts?: { respectFrequency?: boolean },
): Promise<boolean> {
    if (opts?.respectFrequency !== false) {
        const key = `gate.prompted.${id}.${trigger}`;
        try {
            const store = getOrCreateGateStore();
            const last = store.getNumber(key) ?? 0;
            if (Date.now() - last < PROMPT_TTL_MS) {
                return false;
            }
            store.set(key, Date.now());
        } catch {
            // 存储不可用就照弹，别让频控把提示吞掉
        }
    }
    atomStore.set(gateStateAtom, { id, trigger });
    return true;
}

export function dismissGate(): void {
    atomStore.set(gateStateAtom, null);
}

// ─────────────────────── 送去系统页之后的回场复检 ─────────────────────────

/**
 * 用户点「去设置」后被送走的闸门 id。
 *
 * 为什么需要：跳系统页是「离开 App」，1.5s 定时复检根本等不到用户回来
 * （系统页停留通常远超 1.5s）。必须由 AppState 回前台来兜住：
 *   回前台 → 复检 pending 的那一条 → 仍缺就再弹一次（不频控）。
 */
let pendingGateId: GateId | null = null;

export function markGatePending(id: GateId): void {
    pendingGateId = id;
}

export function takePendingGate(): GateId | null {
    const id = pendingGateId;
    pendingGateId = null;
    return id;
}
