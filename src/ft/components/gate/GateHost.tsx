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
import { hasConsented } from '@/ft/components/legal/state';
import PermissionSetup from '@/ft/components/onboarding/PermissionSetup';
import { maybeShowOnboarding } from '@/ft/components/onboarding/state';
import { openGate, probeGate, takePendingGate } from '@/ft/core/gates';
import { PlaybackState } from '@/native/audioEngine';


import GateSheet from './GateSheet';

export default function GateHost() {
    const playback = usePlaybackState();

    useEffect(() => {
        // 顺序必须是「用户须知 → 权限引导」。没同意须知前，一条权限弹窗都不许出现。
        // 同意后再进入权限引导（storage/通知/后台/悬浮窗）。
        let timer: ReturnType<typeof setTimeout> | null = null;
        let interval: ReturnType<typeof setInterval> | null = null;
        const startPermissionFlow = () => {
            maybeShowOnboarding();
            void probeGate('battery').then(status => {
                if (status === 'missing') {
                    void openGate('battery', 'startup');
                }
            });
        };
        const schedule = () => {
            if (hasConsented()) {
                timer = setTimeout(startPermissionFlow, 600);
                return;
            }
            interval = setInterval(() => {
                if (hasConsented() && interval) {
                    clearInterval(interval);
                    interval = null;
                    timer = setTimeout(startPermissionFlow, 600);
                }
            }, 500);
        };
        schedule();
        return () => {
            if (timer) clearTimeout(timer);
            if (interval) clearInterval(interval);
        };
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
