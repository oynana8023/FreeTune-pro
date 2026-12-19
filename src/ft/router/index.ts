import {
    createNavigationContainerRef,
    useNavigation,
    useRoute,
} from '@react-navigation/native';
import { atom } from 'jotai';
import { useCallback } from 'react';
import { LogBox } from 'react-native';

LogBox.ignoreLogs([
    'Non-serializable values were found in the navigation state',
]);

/**
 * 全局导航引用（React Navigation 官方推荐）。
 *
 * 用于脱离 navigator 组件树上下文的场景——例如桌面式外壳 DesktopShell /
 * DesktopSidebar 挂在 NavigationContainer 内、但位于 Stack.Navigator 外层，
 * 无法使用 useNavigation / useNavigationState（这些 hook 在 navigator 外会
 * 拿到 undefined state 并崩溃）。通过 ref 导航与读取焦点路由则完全不依赖树位置。
 */
export const navigationRef = createNavigationContainerRef<any>();

/** 当前焦点路由名 atom，由 NavigationContainer 的 onStateChange 写入 */
export const currentRouteAtom = atom<string>('home');

/** 脱离 navigator 上下文的安全导航（桌面侧栏等外壳组件使用） */
export function navigateTo<T extends RoutePaths>(
    route: T,
    params?: RouterParams[T],
) {
    if (navigationRef.isReady()) {
        // createNavigationContainerRef<any> 的 navigate 在 7.x 泛型较严格，
        // 用 as any 传入路由名与参数（路由名仍是类型安全的 RoutePaths 子集）。
        (navigationRef.navigate as any)(route, params);
    }
}

/** 路由key */
export const ROUTE_PATH = {
    /** 主页 */
    HOME: 'home',
    /** 音乐播放页 */
    MUSIC_DETAIL: 'music-detail',
    /** 独立歌词页（从播放页点唱片进入） */
    LYRIC_DETAIL: 'lyric-detail',
    /** 歌词编辑页 */
    LYRIC_EDITOR: 'lyric-editor',
    /** 评论页 */
    MUSIC_COMMENTS: 'music-comments',
    /** MV 播放页 */
    MV_DETAIL: 'mv-detail',
    /** 海报歌词选择页 */
    POSTER_LYRIC_PICK: 'poster-lyric',
    /** 海报底图选择页 */
    POSTER_IMAGE_PICK: 'poster-image',
    /** 新碟速递列表页 */
    NEW_ALBUM_LIST: 'new-album-list',
    /** 分享海报（全屏二级页） */
    POSTER_EDITOR: 'poster-editor',
    /** 搜索页 */
    SEARCH_PAGE: 'search-page',
    /** 本地歌单页 */
    LOCAL_SHEET_DETAIL: 'local-sheet-detail',
    /** 本地合集详情（文件夹/专辑/歌手） */
    LOCAL_COLLECTION_DETAIL: 'local-collection-detail',
    /** 专辑页 */
    ALBUM_DETAIL: 'album-detail',
    /** 歌手页 */
    ARTIST_DETAIL: 'artist-detail',
    /** 榜单页 */
    TOP_LIST: 'top-list',
    /** 榜单详情页 */
    TOP_LIST_DETAIL: 'top-list-detail',
    /** 设置首页（设置分类列表，桌面侧栏入口） */
    SETTING_HOME: 'setting-home',
    /** 设置页（带 type 的具体设置子页） */
    SETTING: 'setting',
    /** 酷狗概念版账号 */
    KUGOU_ACCOUNT: 'kugou-account',
    /** 通用插件账号页（按 platform 进，各插件一份账号） */
    PLUGIN_ACCOUNT: 'plugin-account',
    /** 隐私与数据 */
    PRIVACY: 'privacy',
    /** 本地音乐 */
    LOCAL: 'local',
    /** 正在下载 */
    DOWNLOADING: 'downloading',
    /** 从歌曲列表中搜索 */
    SEARCH_MUSIC_LIST: 'search-music-list',
    /** 批量编辑 */
    MUSIC_LIST_EDITOR: 'music-list-editor',
    /** 选择文件夹 */
    FILE_SELECTOR: 'file-selector',
    /** 推荐歌单 */
    RECOMMEND_SHEETS: 'recommend-sheets',
    /** 每日惊喜（从全部榜单随机抽歌） */
    SURPRISE_SONGS: 'surprise-songs',
    /** 歌单详情 */
    PLUGIN_SHEET_DETAIL: 'plugin-sheet-detail',
    /** 收藏歌单列表（插件来源） */
    STARRED_SHEETS: 'starred-sheets',
    /** 我的歌单列表（本地歌单，桌面侧栏独立入口） */
    MY_SHEETS: 'my-sheets',
    /** 音乐时光机（听歌统计） */
    MUSIC_TIMELINE: 'music-timeline',
    /** 历史记录 */
    HISTORY: 'history',
    /** 自定义主题 */
    SET_CUSTOM_THEME: 'set-custom-theme',
    /** 权限管理 */
    PERMISSIONS: 'permissions',
    /** 错误日志 */
    ERROR_LOG: 'error-log',
    /** 备份恢复结果 */
    RESTORE_RESULT: 'restore-result',
    /** 免费听列表页 */
    FREE_SONGS: 'free-songs',
    /** 歌手列表页 */
    ARTIST_LIST: 'artist-list',
    /** MV 列表页 */
    MV_LIST: 'mv-list',
} as const;

type ValueOf<T> = T[keyof T];
type RoutePaths = ValueOf<typeof ROUTE_PATH>;

type RouterParamsBase = Record<RoutePaths, any>;
/** 路由参数 */
export interface RouterParams extends RouterParamsBase {
    home: undefined;
    'music-detail': undefined;
    'lyric-detail': undefined;
    'lyric-editor': {
        musicItem?: IMusic.IMusicItem;
    };
    'music-comments': {
        musicItem?: IMusic.IMusicItem;
    };
    'mv-detail': {
        mvItem: IMv.IMvItem;
        musicItem?: IMusic.IMusicItem;
    };
    'poster-lyric': {
        musicItem?: IMusic.IMusicItem;
        /** 歌词编辑页带过来的整首词 */
        lyrics?: string[];
        selected?: string[];
    };
    'poster-image': {
        musicItem?: IMusic.IMusicItem;
    };
    'new-album-list': Record<string, never>;
    'poster-editor': {
        musicItem?: IMusic.IMusicItem;
        musicSheet?: IMusic.IMusicSheetItemBase & {
            musicList?: IMusic.IMusicItem[];
        };
        lyricLines?: string[];
    };
    'search-page': {
        /** 外部传入的搜索关键词（如点歌手/专辑名跳转搜索） */
        keyword?: string;
        /** 自动定位到的搜索结果标签 */
        type?: ICommon.SupportMediaType;
    };
    'local-sheet-detail': {
        id: string;
    };
    'local-collection-detail': {
        view: 'folders' | 'albums' | 'artists';
        key: string;
        title: string;
    };
    'album-detail': {
        albumItem: IAlbum.IAlbumItem;
    };
    'artist-detail': {
        artistItem: IArtist.IArtistItem;
        pluginHash: string;
    };
    'setting-home': undefined;
    setting: {
        type: string;
        /** 需要定位到的那一行的配置键（如 basic.useCelluarNetworkPlay）：进入后滚动到该行并短暂高亮 */
        anchor?: string;
    };
    local: undefined;
    downloading: undefined;
    'search-music-list': {
        musicList: IMusic.IMusicItem[] | null;
        musicSheet?: IMusic.IMusicSheetItem;
    };
    'music-list-editor': {
        musicSheet?: Partial<IMusic.IMusicSheetItem>;
        musicList: IMusic.IMusicItem[] | null;
    };
    'file-selector': {
        fileType?: 'folder' | 'file' | 'file-and-folder'; // 10: folder 11: file and folder,
        multi?: boolean; // 是否多选
        actionText?: string; // 底部行动点的文本
        actionIcon?: string; // 底部行动点的图标
        onAction?: (
            selectedFiles: {
                path: string;
                type: 'file' | 'folder';
            }[],
        ) => Promise<boolean>; // true会自动关闭，false会停在当前页面
        matchExtension?: (path: string) => boolean;
    };
    'top-list-detail': {
        pluginHash: string;
        topList: IMusic.IMusicSheetItemBase;
    };
    'plugin-sheet-detail': {
        pluginHash?: string;
        sheetInfo: IMusic.IMusicSheetItemBase;
    };
    'surprise-songs': undefined;
    'starred-sheets': undefined;
    'my-sheets': undefined;
    'music-timeline': undefined;
    'error-log': undefined;
    'restore-result': {
        result: import('@/core/backup').RestoreBackupResult;
    };
    'free-songs': undefined;
    'artist-list': undefined;
    'mv-list': undefined;
}

/**
 * 路由参数Hook
 *
 * 【崩溃防护】无参数深链进入、或从桌面侧栏 navigateTo 跳转未带 params 时，
 * route.params 为 undefined，页面里 `const { type } = useParams()` 会直接抛
 * `Cannot read property 'type' of undefined`。这里统一兜底为空对象，
 * 一处修复覆盖所有二级页面的解构，避免逐个页面补 `?? {}`。
 */
export function useParams<T extends RoutePaths>(): RouterParams[T] {
    const route = useRoute<any>();

    const routeParams = route?.params ?? {};
    return routeParams as RouterParams[T];
}

/** 导航 */
export function useNavigate() {
    const navigation = useNavigation<any>();

    const navigate = useCallback(
        function <T extends RoutePaths>(route: T, params?: RouterParams[T]) {
            navigation.navigate(route, params);
        },
        [navigation],
    );

    return navigate;
}
