/**
 * 闸门宿主：挂在 Provider 树里，负责
 *   1) 渲染 GateSheet；
 *   2) 首启检查「后台保活」（熄屏续播最要紧的一项）；
 *   3) 首次真正出声时检查「通知权限」。
 * 频控在 openGate 内做，这里可以放心多次调用。
 */
import React, { useEffect } from 'react';
import { AppState } from 'react-native';

import { usePlaybackState } from '@/compat/trackPlayer';
import LegalGate from '@/ft/components/legal/LegalGate';
import PermissionSetup from '@/ft/components/onboarding/PermissionSetup';
import { maybeShowOnboarding } from '@/ft/components/onboarding/state';
import { openGate, probeGate, takePendingGate } from '@/ft/core/gates';
import { PlaybackState } from '@/native/audioEngine';


import GateSheet from './GateSheet';

export default function GateHost() {
    const playback = usePlaybackState();

    useEffect(() => {
        // 首启：先亮出完整权限引导（存储/通知/后台/悬浮窗，各自直达）；
        // 已经看过引导的，改为在启动时补一次「后台保活」提示。
        const timer = setTimeout(() => {
            maybeShowOnboarding();
            void probeGate('battery').then(status => {
                if (status === 'missing') {
                    void openGate('battery', 'startup');
                }
            });
        }, 1200);
        return () => clearTimeout(timer);
    }, []);

    // 用户被送去系统页（电池/通知/存储/悬浮窗）后，回前台立刻复检：
    // 仍缺就再弹一次（不频控），缺的已经开好就安静收场。
    useEffect(() => {
        let busy = false;
        const sub = AppState.addEventListener('change', next => {
            if (next !== 'active' || busy) {
                return;
            }
            const pending = takePendingGate();
            if (!pending) {
                return;
            }
            busy = true;
            void probeGate(pending)
                .then(status => {
                    if (status === 'missing') {
                        void openGate(pending, 'still-missing', {
                            respectFrequency: false,
                        });
                    }
                })
                .finally(() => {
                    busy = false;
                });
        });
        return () => sub.remove();
    }, []);

    useEffect(() => {
        if (playback !== PlaybackState.Playing) {
            return;
        }
        void probeGate('notification').then(status => {
            if (status === 'missing') {
                void openGate('notification', 'firstPlay');
            }
        });
    }, [playback]);

    return (
        <>
            <GateSheet />
            <LegalGate />
            <PermissionSetup />
        </>
    );
}
