import { GlobalState } from '@ft/utils/stateMapper';
import {
    DarkTheme as _DarkTheme,
    DefaultTheme as _DefaultTheme,
} from '@react-navigation/native';
import Color from 'color';

import Config from '@/compat/appConfig';

import type { CustomizedColors } from '@ft/types/colors';

/**
 * 暖阳主题色板（与 constants/conceptTokens.ts 的 conceptLight / conceptDark 同源）。
 *
 * 关键点：本项目的公共组件（输入框/按钮/Toast/Loading/列表项/分割线/Dialog/
 * 面板头部/底部音乐栏等）走 React Navigation 的 theme → useColors()，
 * 而新页面走 useConceptPalette()。两套入口必须指向同一套暖阳色，
 * 否则会出现「新页面暖阳、弹窗输入框冷灰蓝」的主题割裂。
 * 因此这里把默认亮/暗色板直接对齐到暖阳 token，所有 useColors() 组件自动统一。
 */
export const lightTheme = {
    id: 'p-light',
    ..._DefaultTheme,
    colors: {
        ..._DefaultTheme.colors,
        background: 'transparent',
        text: '#3B2E25',
        textSecondary: Color('#3B2E25').alpha(0.7).toString(),
        primary: '#DF7B45',
        pageBackground: '#FBF6EF',
        shadow: 'rgba(150,105,70,0.16)',
        appBar: '#FBE3C6',
        appBarText: '#3B2E25',
        // 与 conceptTokens.surfaceGlass(0.78) 对齐，避免播放条比卡片「更白」
        musicBar: 'rgba(255,255,255,0.82)',
        musicBarText: '#3B2E25',
        divider: 'rgba(150,105,70,0.12)',
        listActive: 'rgba(223,123,69,0.12)', // 在手机上表现是ripple
        mask: 'rgba(59,46,37,0.42)',
        backdrop: '#FBF6EF',
        // 奶白而非纯白：Tab 栏压在 #FBF6EF 页面上时不能出现硬色块
        tabBar: 'rgba(251,244,233,0.94)',
        placeholder: '#F7EDE1',
        success: '#5C8A4A',
        danger: '#D9603F',
        info: '#DF7B45',
        card: 'rgba(255,255,255,0.9)',
        notification: '#FFFFFF',
    },
};

export const darkTheme = {
    id: 'p-dark',
    ..._DarkTheme,
    colors: {
        ..._DarkTheme.colors,
        background: 'transparent',
        text: '#F5EADF',
        textSecondary: Color('#F5EADF').alpha(0.7).toString(),
        primary: '#F0A26E',
        pageBackground: '#211915',
        shadow: 'rgba(0,0,0,0.34)',
        appBar: '#3A2A22',
        appBarText: '#F5EADF',
        musicBar: 'rgba(50,39,32,0.82)',
        musicBarText: '#F5EADF',
        divider: 'rgba(255,255,255,0.08)',
        listActive: 'rgba(240,162,110,0.14)', // 在手机上表现是ripple
        mask: 'rgba(20,14,10,0.72)',
        backdrop: '#322720',
        tabBar: 'rgba(33,25,21,0.94)',
        placeholder: '#3A2D25',
        success: '#8FB77A',
        danger: '#E0795A',
        info: '#F0A26E',
        card: 'rgba(50,39,32,0.92)',
        notification: '#322720',
    },
};

interface IBackgroundInfo {
    url?: string;
    blur?: number;
    opacity?: number;
}

/**
 * 初始值必须是亮色：Theme.setup() 由业务启动序列调用，而首渲染早于它。
 * 原来初值是 darkTheme，setup 从未被调用时整 App 永远停在夜间——
 * 这就是「每次启动默认暗黑」的根因。
 */
const themeStore = new GlobalState(lightTheme);
const backgroundStore = new GlobalState<IBackgroundInfo | null>(null);

function setup() {
    // 默认暖阳亮色；老用户已持久化的选择不受影响
    const currentTheme =
        Config.getConfig<string>('theme.selectedTheme') ?? 'p-light';

    if (currentTheme === 'p-dark') {
        themeStore.setValue(darkTheme);
    } else if (currentTheme === 'p-light') {
        themeStore.setValue(lightTheme);
    } else {
        /**
         * 自定义主题继承当前基线（亮/暗），只覆盖用户改动的颜色。
         * 原来这里写死 dark: true，导致用户在亮色下只改主色就被整 App
         * 判成暗色（useConceptPalette 直接按 theme.dark 二选一）。
         */
        const baseDark =
            Config.getConfig<boolean>('theme.customBaseDark') ?? true;
        const base = baseDark ? darkTheme : lightTheme;
        themeStore.setValue({
            id: currentTheme,
            dark: baseDark,
            fonts: base.fonts,
            // @ts-ignore
            colors:
                Config.getConfig<CustomizedColors>('theme.colors') ??
                base.colors,
        });
    }

    const bgUrl = Config.getConfig<string>('theme.background');
    const bgBlur = Config.getConfig<number>('theme.backgroundBlur');
    const bgOpacity = Config.getConfig<number>('theme.backgroundOpacity');

    backgroundStore.setValue({
        url: bgUrl,
        blur: bgBlur ?? 20,
        opacity: bgOpacity ?? 0.6,
    });
}

function setTheme(
    themeName: string,
    extra?: {
        colors?: Partial<CustomizedColors>;
        background?: IBackgroundInfo;
    },
) {
    if (themeName === 'p-light') {
        themeStore.setValue(lightTheme);
    } else if (themeName === 'p-dark') {
        themeStore.setValue(darkTheme);
    } else {
        // 继承切到自定义主题之前的明暗基线，不再一律判为暗色
        const current = themeStore.getValue();
        const baseDark = current?.dark ?? false;
        const base = baseDark ? darkTheme : lightTheme;
        themeStore.setValue({
            id: themeName,
            dark: baseDark,
            fonts: base.fonts,
            colors: {
                ...base.colors,
                ...(extra?.colors ?? {}),
            },
        });
        Config.setConfig('theme.customBaseDark', baseDark);
    }

    Config.setConfig('theme.selectedTheme', themeName);
    Config.setConfig('theme.colors', themeStore.getValue().colors);

    if (extra?.background) {
        const currentBg = backgroundStore.getValue();
        let newBg: IBackgroundInfo = {
            blur: 20,
            opacity: 0.6,
            ...(currentBg ?? {}),
            url: undefined,
        };
        if (typeof extra.background.blur === 'number') {
            newBg.blur = extra.background.blur;
        }
        if (typeof extra.background.opacity === 'number') {
            newBg.opacity = extra.background.opacity;
        }
        if (extra.background.url) {
            newBg.url = extra.background.url;
        }

        Config.setConfig('theme.background', newBg.url);
        Config.setConfig('theme.backgroundBlur', newBg.blur);
        Config.setConfig('theme.backgroundOpacity', newBg.opacity);

        backgroundStore.setValue(newBg);
    }
}

function setColors(colors: Partial<CustomizedColors>) {
    const currentTheme = themeStore.getValue();
    if (currentTheme.id !== 'p-light' && currentTheme.id !== 'p-dark') {
        const newTheme = {
            ...currentTheme,
            colors: {
                ...currentTheme.colors,
                ...colors,
            },
        };
        Config.setConfig('theme.customColors', newTheme.colors);
        Config.setConfig('theme.colors', newTheme.colors);
        themeStore.setValue(newTheme);
    }
}

function setBackground(backgroundInfo: Partial<IBackgroundInfo>) {
    const currentBackgroundInfo = backgroundStore.getValue();
    let newBgInfo = {
        ...(currentBackgroundInfo ?? {
            opacity: 0.6,
            blur: 20,
        }),
    };
    if (typeof backgroundInfo.blur === 'number') {
        Config.setConfig('theme.backgroundBlur', backgroundInfo.blur);
        newBgInfo.blur = backgroundInfo.blur;
    }
    if (typeof backgroundInfo.opacity === 'number') {
        Config.setConfig('theme.backgroundOpacity', backgroundInfo.opacity);
        newBgInfo.opacity = backgroundInfo.opacity;
    }
    if (backgroundInfo.url !== undefined) {
        Config.setConfig('theme.background', backgroundInfo.url);
        newBgInfo.url = backgroundInfo.url;
    }
    backgroundStore.setValue(newBgInfo);
}

const configableColorKey: Array<keyof CustomizedColors> = [
    'primary',
    'text',
    'appBar',
    'appBarText',
    'musicBar',
    'musicBarText',
    'pageBackground',
    'backdrop',
    'card',
    'placeholder',
    'tabBar',
    'notification',
];

const Theme = {
    setup,
    setTheme,
    setBackground,
    setColors,
    useTheme: themeStore.useValue,
    getTheme: themeStore.getValue,
    useBackground: backgroundStore.useValue,
    configableColorKey,
};

export default Theme;
