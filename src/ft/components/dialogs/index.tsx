import React from 'react';

import components from './components';
import { dialogInfoStore } from './useDialog';

import type { DialogComponents } from './dialogTypes';

/** 实现 barrel 的形状与 dialogTypes 契约对齐；这里做一次收口便于按名索引 */
const DialogMap = components as DialogComponents;

export default function () {
    const dialogInfoState = dialogInfoStore.useValue();

    const Component = dialogInfoState.name
        ? DialogMap[dialogInfoState.name]
        : null;

    return Component ? (
        <Component {...(dialogInfoState.payload ?? {})} />
    ) : null;
}
