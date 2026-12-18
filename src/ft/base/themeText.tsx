import { CustomizedColors } from '@ft/hooks/useColors';
import { mapLegacyColor, useConceptPalette } from '@ft/tokens/conceptTokens';
import { APP_FONT_FAMILY } from '@ft/tokens/font';
import { fontSizeConst, fontWeightConst } from '@ft/tokens/uiConst';
import { useFontScale } from '@ft/utils/textScale';
import React from 'react';
import { Text, TextProps } from 'react-native';

import { sanitizeDisplayText } from '@/utils/displayText';

type IThemeTextProps = TextProps & {
    color?: string;
    fontColor?: keyof CustomizedColors;
    fontSize?: keyof typeof fontSizeConst;
    fontWeight?: keyof typeof fontWeightConst;
    opacity?: number;
};

export default function ThemeText(props: IThemeTextProps) {
    const palette = useConceptPalette();
    // 订阅字号档位：切换后已挂载的文本立刻重排版，不必重启 App
    useFontScale();
    const {
        style,
        color,
        children,
        fontSize = 'content',
        fontColor = 'text',
        fontWeight = 'regular',
        opacity,
    } = props;

    const themeStyle = {
        color: color ?? mapLegacyColor(fontColor, palette),
        fontSize: fontSizeConst[fontSize],
        fontWeight: fontWeightConst[fontWeight],
        fontFamily: APP_FONT_FAMILY,
        includeFontPadding: false,
        opacity,
    };

    const _style = Array.isArray(style)
        ? [themeStyle, ...style]
        : [themeStyle, style];

    return (
        <Text
            {...props}
            style={_style}
            // 系统「字体大小」要大字号就跟着放大：之前全局 false，等于把无障碍设置废掉。
            // 上限定 1.2 倍，避免 1.3 倍以上把固定行高的列表行撑出截断。
            allowFontScaling={props.allowFontScaling ?? true}
            maxFontSizeMultiplier={props.maxFontSizeMultiplier ?? 1.2}
        >
            {/* 显示层统一清洗：接口里的 &amp; / 零宽字符在这一处兜住，
                业务数据（收藏/缓存/去重）仍用原值 */}
            {typeof children === 'string'
                ? sanitizeDisplayText(children)
                : children}
        </Text>
    );
}
