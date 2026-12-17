import React from 'react';

import panels from './types';
import { panelInfoStore } from './usePanel';

import type { PanelComponents } from './panelTypes';

/** 实现 barrel 的形状与 panelTypes 契约对齐；这里做一次收口便于按名索引 */
const PanelMap = panels as PanelComponents;

function Panels() {
    const panelInfoState = panelInfoStore.useValue();

    const Component = panelInfoState.name
        ? PanelMap[panelInfoState.name]
        : null;

    return Component ? <Component {...(panelInfoState.payload ?? {})} /> : null;
}

export default React.memo(Panels, () => true);
