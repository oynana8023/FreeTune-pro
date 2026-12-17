/**
 * 颜色结构类型（纯类型、无运行时依赖）
 *
 * 原本定义在 `@ft/hooks/useColors`，导致 theme 要反向 type 引用 hooks 而成环。
 * 这里下沉到叶子类型文件：theme / useColors / 组件都从这里取类型，方向单向。
 */
import type { Theme as NavTheme } from '@react-navigation/native';

/** 颜色结构沿用 React Navigation 的 Theme 定义（只借用类型） */
type IColors = NavTheme['colors'];

export interface CustomizedColors extends IColors {
    /** 普通文字 */
    text: string;
    /** 副标题文字颜色 */
    textSecondary?: string;
    /** 高亮文本颜色，也就是主色调 */
    textHighlight?: string;
    /** 页面背景 */
    pageBackground?: string;
    /** 阴影 */
    shadow?: string;
    /** 标题栏颜色 */
    appBar?: string;
    /** 标题栏字体颜色 */
    appBarText?: string;
    /** 音乐栏颜色 */
    musicBar?: string;
    /** 音乐栏字体颜色 */
    musicBarText?: string;
    /** 分割线 */
    divider?: string;
    /** 高亮颜色 */
    listActive?: string;
    /** 输入框背景色 */
    placeholder?: string;
    /** 弹窗、浮层、菜单背景色 */
    backdrop?: string;
    /** 卡片背景色 */
    card: string;
    /** paneltabbar 背景色 */
    tabBar?: string;
}
