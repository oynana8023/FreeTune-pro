/**
 * 用户须知闸门：未同意就完全挡住主界面（不是提示条，是首屏）。
 * 放在 GateHost 里，先于权限引导出现。
 */
import React, { useEffect, useState } from 'react';
import { Modal } from 'react-native';

import LegalConsent from './LegalConsent';
import { hasConsented } from './state';

export default function LegalGate() {
    const [done, setDone] = useState(hasConsented());

    // 首次启动或条款升版：直接全屏挡住
    useEffect(() => {
        setDone(hasConsented());
    }, []);

    if (done) {
        return null;
    }

    return (
        <Modal visible transparent={false} animationType="none" statusBarTranslucent onRequestClose={() => undefined}>
            <LegalConsent onDone={() => setDone(true)} />
        </Modal>
    );
}
