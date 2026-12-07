import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { useTheme } from "@react-navigation/native";
import { useMemo } from "react";


export interface IPlayerForeground {
    /** 主文字 / 主图标 */
    primary: string;
    /** 次级文字 */
    secondary: string;
    /** 弱化文字（未激活歌词、说明） */
    dim: string;
    /** 强调色（当前播放进度、高亮歌词） */
    accent: string;
    /** 与 primary 相反的实心按钮底色 */
    contrast: string;
    /** 圆形图标按钮的淡色底（暖阳：淡杏 / 夜间：淡白） */
    glassBg: string;
}

/**
 * 播放页前景色（暖阳主题）
 *
 * 背景是「封面模糊 + 暖色白纱」的通透感，写死白色会在亮色模式下变成白底白字。
 * 这里统一从暖阳 token 取前景色：
 * - 亮色：暖棕 Primary #5A3A2E
 * - 暗色：暖白 #F6E4D4
 * 强调色取暖阳橙，contrast 取相反实心底色。播放页所有图标、歌词、进度条
 * 都从这里取值，避免单点写死。
 */
export default function usePlayerForeground(): IPlayerForeground {
    const { dark } = useTheme();
    const palette = useConceptPalette();

    return useMemo(() => {
        const fg = palette.playerForeground;
        return {
            primary: fg,
            secondary: dark ? "rgba(246,228,212,0.72)" : "rgba(90,58,46,0.68)",
            dim: dark ? "rgba(246,228,212,0.42)" : "rgba(90,58,46,0.38)",
            accent: palette.accent,
            contrast: dark ? "#2A1A12" : "#FFFFFF",
            glassBg: dark ? "rgba(246,228,212,0.1)" : "rgba(223,123,69,0.12)",
        };
    }, [dark, palette]);
}
