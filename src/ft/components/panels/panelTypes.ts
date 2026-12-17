/**
 * 面板集合的类型契约（纯类型、不含组件实现）。
 *
 * 与 `./types` 实现 barrel 解耦：本文件只声明「面板名 → 组件」的映射形状，
 * 不 import 任何具体组件；store / 入口 / 面板组件都可依赖本文件，
 * 避免为取面板名类型而反向 import types barrel 形成闭环。
 */
import type { ComponentType } from 'react';

/** 面板组件映射：键为面板名，值为对应组件（props 由各自实现定义） */
export type PanelComponents = Record<string, ComponentType<any>>;

/** 面板名联合类型（取自组件映射的键） */
export type PanelKey = keyof PanelComponents;

/** 浮层信息：name 为面板名，payload 为透传给面板组件的 props */
export interface PanelInfo<K extends PanelKey = PanelKey, P = any> {
    name: K | null;
    payload: P;
}
