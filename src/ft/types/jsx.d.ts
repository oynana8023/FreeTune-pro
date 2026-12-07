/**
 * React 19 移除了全局 `JSX` 命名空间（改由 `React.JSX` 提供）。
 * FreeTune 表层有若干组件沿用旧写法 `JSX.Element`，
 * 这里补一个最小全局别名，避免全量改写文件。
 */
import type * as React from 'react';

declare global {
    namespace JSX {
        type Element = React.ReactElement<any, any>;
        type ElementClass = React.Component<any, any>;
        type ElementType = React.ElementType;
    }
}
