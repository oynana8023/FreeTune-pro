import type { ResumeMode, SortType } from '@/constants/commonConst';
import type { CustomizedColors } from '@ft/types/colors';

export interface IAppConfigProperties {
    $schema: '2';
    // Basic
    'basic.autoPlayWhenAppStart': boolean;
    'basic.useCelluarNetworkPlay': boolean;
    'basic.useCelluarNetworkDownload': boolean;
    'basic.maxDownload': number;
    'basic.clickMusicInSearch': 'playMusic' | 'playMusicAndReplace';
    'basic.clickMusicInAlbum': 'playAlbum' | 'playMusic';
    'basic.downloadPath': string;
    'basic.notInterrupt': boolean;
    'basic.tempRemoteDuck': 'pause' | 'lowerVolume';
    'basic.tempRemoteDuckVolume': 0.3 | 0.5 | 0.8;
    'basic.autoStopWhenError': boolean;
    'basic.pluginCacheControl': string;
    'basic.maxCacheSize': number;
    'basic.defaultPlayQuality': IMusic.IQualityKey;
    'basic.playQualityOrder': 'asc' | 'desc';
    'basic.defaultDownloadQuality': IMusic.IQualityKey;
    'basic.downloadQualityOrder': 'asc' | 'desc';
    'basic.musicDetailAwake': boolean;
    'basic.maxHistoryLen': number;
    'basic.autoUpdatePlugin': boolean;
    'basic.notCheckPluginVersion': boolean;
    'basic.lazyLoadPlugin': boolean;
    'basic.associateLyricType': 'input' | 'search';
    'basic.musicOrderInLocalSheet': SortType;
    'basic.tryChangeSourceWhenPlayFail': boolean;
    /** 专辑页在音源取不到歌时，是否允许走第三方公开接口兜底（默认开，但会在页面上说明来源） */
    'basic.albumFallbackEnabled': boolean;

    // Lyric
    'lyric.showStatusBarLyric': boolean;
    'lyric.topPercent': number;
    'lyric.leftPercent': number;
    'lyric.align': number;
    'lyric.color': string;
    'lyric.backgroundColor': string;
    'lyric.widthPercent': number;
    'lyric.fontSize': number;
    'lyric.detailFontSize': number;
    'lyric.autoSearchLyric': boolean;
    /** 桌面歌词卡片歌词颜色 */
    'lyric.desktopColor': string;
    /** 桌面歌词字号（sp） */
    'lyric.desktopFontSize': number;
    /** 桌面歌词卡片透明度 0.15~1 */
    'lyric.desktopOpacity': number;
    /** 桌面歌词是否锁定（锁定后需先解锁才能展开） */
    'lyric.desktopLocked': boolean;
    /** 桌面歌词译文颜色 */
    'lyric.desktopTranslationColor': string;
    /** 桌面歌词预设配色下标（-1 表示自定义色） */
    'lyric.desktopPresetIndex': number;
    /** 桌面歌词窗口占屏宽比例 0.45~1（长句折行位置由它决定） */
    'lyric.desktopWidth': number;
    /** 桌面歌词单排/双排：true=同时显示两行歌词 */
    'lyric.desktopDualLine': boolean;

    // Theme
    'theme.background': string;
    'theme.backgroundOpacity': number;
    'theme.backgroundBlur': number;
    'theme.colors': CustomizedColors;
    'theme.customColors'?: CustomizedColors;
    'theme.followSystem': boolean;
    'theme.selectedTheme': string;

    // Backup
    'backup.resumeMode': ResumeMode;

    // Plugin
    'plugin.subscribeUrl': string;

    // WebDAV
    'webdav.url': string;
    'webdav.username': string;
    'webdav.password': string;

    // Debug（保持嵌套结构）
    'debug.errorLog': boolean;
    'debug.traceLog': boolean;
    'debug.devLog': boolean;
}

export type AppConfigPropertyKey = keyof IAppConfigProperties;

export interface IAppConfig<
    T extends IAppConfigProperties = IAppConfigProperties,
> {
    setup(): Promise<void>;

    setConfig<K extends keyof T>(key: K, value?: T[K]): void;

    getConfig<K extends keyof T>(key: K): T[K] | undefined;
}
