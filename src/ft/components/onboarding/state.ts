/** 首启权限引导的显示状态与「是否已看过」标记 */
import { atom } from 'jotai';

import { getOrCreateGateStore } from '@/ft/core/gates/store';
import { atomStore } from '@/utils/atomStore';


const SEEN_KEY = 'onboarding.permissionSetupSeen';

export const onboardingVisibleAtom = atom(false);

/** 首次进入且从未看过引导 → 由 GateHost 拉起 */
export function maybeShowOnboarding(): void {
    try {
        if (getOrCreateGateStore().getBoolean(SEEN_KEY) === true) {
            return;
        }
    } catch {
        // 存储不可用时当作没看过，宁可多提示一次
    }
    atomStore.set(onboardingVisibleAtom, true);
}

export function dismissOnboarding(): void {
    atomStore.set(onboardingVisibleAtom, false);
    try {
        getOrCreateGateStore().set(SEEN_KEY, true);
    } catch {
        // 写不进去也无所谓：下次启动再弹一次
    }
}
