/**
 * 字号档位（小 / 标准 / 大）
 *
 * 取舍：不直接放大系统字体缩放（那会把固定行高的列表撑破），
 * 而是给 ThemeText 的字号 token 乘一个系数，布局间距保持原样。
 *
 * 为什么用 GlobalState：字号 token 是 getter，只有渲染时读才有意义；
 * 订阅一份值并在切换时通知，已挂载的 ThemeText 会立刻按新系数重算，
 * 不需要重启 App。
 */
import { GlobalState } from "@ft/utils/stateMapper";

import Config from "@/compat/appConfig";


export type FontScaleKey = "small" | "normal" | "large";

/** 系数刻意保守：大档只到 1.12，避免长标题与胶囊按钮被撑出截断 */
const FACTORS: Record<FontScaleKey, number> = {
    small: 0.92,
    normal: 1,
    large: 1.12,
};

export const FONT_SCALE_OPTIONS: { key: FontScaleKey; label: string }[] = [
    { key: "small", label: "小" },
    { key: "normal", label: "标准" },
    { key: "large", label: "大" },
];

function readSaved(): FontScaleKey {
    try {
        const saved = Config.getConfig<string>("appearance.fontScale");
        if (saved === "small" || saved === "normal" || saved === "large") {
            return saved;
        }
    } catch {
        /* 配置不可用时按标准档 */
    }
    return "normal";
}

const scaleStore = new GlobalState<FontScaleKey>(readSaved());

/** 当前档位（token getter 每次渲染都会读，故用同步取值而不是 hook） */
export function currentFontScale(): FontScaleKey {
    return scaleStore.getValue();
}

/** 系数：字号 token 与手工 rpx(字号) 都乘它 */
export function fontScaleFactor(): number {
    return FACTORS[scaleStore.getValue()] ?? 1;
}

export function setFontScale(key: FontScaleKey): void {
    scaleStore.setValue(key);
    try {
        Config.setConfig("appearance.fontScale", key);
    } catch {
        // 存不下来也先在本进程生效
    }
}

/** 订阅档位变化（组件用它触发重渲染） */
export function useFontScale(): FontScaleKey {
    return scaleStore.useValue();
}
