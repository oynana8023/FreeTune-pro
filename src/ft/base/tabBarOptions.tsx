/**
 * react-native-tab-view v4 兼容工具。
 *
 * v4 移除了 `TabBar` 的 `renderLabel`，改为按 route.key 传 `options[key].label`。
 * 我们的页面原本是「统一一个 renderLabel」，这里做等价映射，避免每个页面各写一份。
 */
import type React from 'react';

export interface ITabRouteLike {
    key: string;
}

export function buildTabBarOptions<T extends ITabRouteLike>(
    routes: readonly T[],
    renderTitle: (route: T, focused: boolean, color: string) => React.ReactNode,
): Record<string, { label: (props: { focused: boolean; color: string }) => React.ReactNode }> {
    return Object.fromEntries(
        routes.map(route => [
            route.key,
            {
                label: ({ focused, color }: { focused: boolean; color: string }) =>
                    renderTitle(route, focused, color),
            },
        ]),
    );
}
