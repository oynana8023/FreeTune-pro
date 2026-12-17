/**
 * 对话框集合的类型契约（纯类型、不含组件实现）。
 *
 * 与 `./components` 实现 barrel 解耦：本文件只声明「对话框名 → 组件」的映射形状，
 * 不 import 任何具体组件；store / 入口 / 对话框组件都可依赖本文件，
 * 避免 useDialog 为取对话框名类型而反向 import barrel 形成闭环。
 */
import type { ComponentType } from 'react';

/** 对话框组件映射：键为对话框名，值为对应组件（props 由各自实现定义） */
export type DialogComponents = Record<string, ComponentType<any>>;

/** 对话框名联合类型（取自组件映射的键） */
export type DialogKey = keyof DialogComponents;

/** 浮层信息：name 为对话框名，payload 为透传给对话框组件的 props */
export interface DialogInfo<K extends DialogKey = DialogKey, P = any> {
    name: K | null;
    payload: P;
}
