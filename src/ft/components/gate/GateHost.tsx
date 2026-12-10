/**
 * 闸门宿主：挂在 Provider 树里，负责
 *   1) 渲染 GateSheet；
 *   2) 首启检查「后台保活」（熄屏续播最要紧的一项）；
 *   3) 首次真正出声时检查「通知权限」。
 * 频控在 openGate 内做，这里可以放心多次调用。
 */
import React, { useEffect } from 'react';

import { usePlaybackState } from '@/compat/trackPlayer';
import { openGate, probeGate } from '@/ft/core/gates';
import { PlaybackState } from '@/native/audioEngine';

import GateSheet from './GateSheet';

export default function GateHost() {
    const playback = usePlaybackState();

    useEffect(() => {
        const timer = setTimeout(() => {
            void probeGate('battery').then(status => {
                if (status === 'missing') {
                    void openGate('battery', 'startup');
                }
            });
        }, 2000);
        return () => clearTimeout(timer);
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

    return <GateSheet />;
}
