import Theme from '@ft/theme';
import Color from 'color';
import { useMemo } from 'react';

import type { CustomizedColors } from '@ft/types/colors';

/** 类型下沉到叶子 `@ft/types/colors`，这里重导出以兼容旧导入 */
export type { CustomizedColors } from '@ft/types/colors';

export default function useColors() {
    // 读项目自己的 theme atom：导航的 useTheme 在 NavigationContainer 之外
    // （Providers 里的 PageBackground）会抛 "Couldn't find a theme"，1.0.4.0 首启动崩溃即此
    const { colors } = Theme.useTheme();

    const cColors: CustomizedColors = useMemo(() => {
        return {
            ...colors,
            textSecondary: Color(colors.text).alpha(0.7).toString(),
            // @ts-ignore
            background: colors.pageBackground ?? colors.background,
        };
    }, [colors]);

    return cColors;
}
