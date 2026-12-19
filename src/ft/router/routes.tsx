import AlbumDetail from '@ft/pages/albumDetail';
import ArtistDetail from '@ft/pages/artistDetail';
import ArtistList from '@ft/pages/artistList';
import Downloading from '@ft/pages/downloading';
import ErrorLog from '@ft/pages/errorLog';
import FileSelector from '@ft/pages/fileSelector';
import FreeSongsList from '@ft/pages/freeSongsList';
import History from '@ft/pages/history';
import Home from '@ft/pages/home';
import KugouLiteAccount from '@ft/pages/kugouLite';
import LocalCollectionDetail from '@ft/pages/localCollectionDetail';
import LocalMusic from '@ft/pages/localMusic';
import LyricDetail from '@ft/pages/lyricDetail';
import LyricEditor from '@ft/pages/lyricEditor';
import MusicComments from '@ft/pages/musicComments';
import MusicDetail from '@ft/pages/musicDetail';
import MusicListEditor from '@ft/pages/musicListEditor';
import MusicTimeline from '@ft/pages/musicTimeline';
import MvDetail from '@ft/pages/mvDetail';
import MvList from '@ft/pages/mvList';
import MySheets from '@ft/pages/mySheets';
import NewAlbumList from '@ft/pages/newAlbumList';
import Permissions from '@ft/pages/permissions';
import PluginAccount from '@ft/pages/pluginAccount';
import PluginSheetDetail from '@ft/pages/pluginSheetDetail';
import PosterEditor from '@ft/pages/posterEditor';
import PosterImagePicker from '@ft/pages/posterImagePicker';
import PosterLyricPicker from '@ft/pages/posterLyricPicker';
import Privacy from '@ft/pages/privacy';
import RecommendSheets from '@ft/pages/recommendSheets';
import RestoreResult from '@ft/pages/restoreResult';
import SearchMusicList from '@ft/pages/searchMusicList';
import SearchPage from '@ft/pages/searchPage';
import SetCustomTheme from '@ft/pages/setCustomTheme';
import Setting from '@ft/pages/setting';
import SettingHome from '@ft/pages/setting/settingHome';
import SheetDetail from '@ft/pages/sheetDetail';
import StarredSheets from '@ft/pages/starredSheets';
import SurpriseSongs from '@ft/pages/surpriseSongs';
import TopList from '@ft/pages/topList';
import TopListDetail from '@ft/pages/topListDetail';
import { ROUTE_PATH } from '@ft/router/index';

type ValueOf<T> = T[keyof T];
export type RoutePaths = ValueOf<typeof ROUTE_PATH>;

type IRoutes = {
    path: RoutePaths;
    component: React.ComponentType<Record<string, never>>;
};

export const routes: Array<IRoutes> = [
    {
        path: ROUTE_PATH.HOME,
        component: Home,
    },
    {
        path: ROUTE_PATH.MUSIC_DETAIL,
        component: MusicDetail,
    },
    {
        path: ROUTE_PATH.MV_DETAIL,
        component: MvDetail,
    },
    {
        path: ROUTE_PATH.FREE_SONGS,
        component: FreeSongsList,
    },
    {
        path: ROUTE_PATH.ARTIST_LIST,
        component: ArtistList,
    },
    {
        path: ROUTE_PATH.MV_LIST,
        component: MvList,
    },
    {
        path: ROUTE_PATH.POSTER_EDITOR,
        component: PosterEditor,
    },
    {
        path: ROUTE_PATH.POSTER_LYRIC_PICK,
        component: PosterLyricPicker,
    },
    {
        path: ROUTE_PATH.POSTER_IMAGE_PICK,
        component: PosterImagePicker,
    },
    {
        path: ROUTE_PATH.NEW_ALBUM_LIST,
        component: NewAlbumList,
    },
    {
        path: ROUTE_PATH.MUSIC_COMMENTS,
        component: MusicComments,
    },
    {
        path: ROUTE_PATH.LYRIC_DETAIL,
        component: LyricDetail,
    },
    {
        path: ROUTE_PATH.LYRIC_EDITOR,
        component: LyricEditor,
    },
    {
        path: ROUTE_PATH.TOP_LIST,
        component: TopList,
    },
    {
        path: ROUTE_PATH.TOP_LIST_DETAIL,
        component: TopListDetail,
    },
    {
        path: ROUTE_PATH.SEARCH_PAGE,
        component: SearchPage,
    },
    {
        path: ROUTE_PATH.LOCAL_SHEET_DETAIL,
        component: SheetDetail,
    },
    {
        path: ROUTE_PATH.LOCAL_COLLECTION_DETAIL,
        component: LocalCollectionDetail,
    },
    {
        path: ROUTE_PATH.ALBUM_DETAIL,
        component: AlbumDetail,
    },
    {
        path: ROUTE_PATH.ARTIST_DETAIL,
        component: ArtistDetail,
    },
    {
        path: ROUTE_PATH.SETTING_HOME,
        component: SettingHome,
    },
    {
        path: ROUTE_PATH.KUGOU_ACCOUNT,
        component: KugouLiteAccount,
    },
    {
        path: ROUTE_PATH.PLUGIN_ACCOUNT,
        component: PluginAccount,
    },
    {
        path: ROUTE_PATH.PRIVACY,
        component: Privacy,
    },
    {
        path: ROUTE_PATH.SETTING,
        component: Setting,
    },
    {
        path: ROUTE_PATH.LOCAL,
        component: LocalMusic,
    },
    {
        path: ROUTE_PATH.DOWNLOADING,
        component: Downloading,
    },
    {
        path: ROUTE_PATH.SEARCH_MUSIC_LIST,
        component: SearchMusicList,
    },
    {
        path: ROUTE_PATH.MUSIC_LIST_EDITOR,
        component: MusicListEditor,
    },
    {
        path: ROUTE_PATH.FILE_SELECTOR,
        component: FileSelector,
    },
    {
        path: ROUTE_PATH.RECOMMEND_SHEETS,
        component: RecommendSheets,
    },
    {
        path: ROUTE_PATH.SURPRISE_SONGS,
        component: SurpriseSongs,
    },
    {
        path: ROUTE_PATH.PLUGIN_SHEET_DETAIL,
        component: PluginSheetDetail,
    },
    {
        path: ROUTE_PATH.STARRED_SHEETS,
        component: StarredSheets,
    },
    {
        path: ROUTE_PATH.MY_SHEETS,
        component: MySheets,
    },
    {
        path: ROUTE_PATH.MUSIC_TIMELINE,
        component: MusicTimeline,
    },
    {
        path: ROUTE_PATH.HISTORY,
        component: History,
    },
    {
        path: ROUTE_PATH.SET_CUSTOM_THEME,
        component: SetCustomTheme,
    },
    {
        path: ROUTE_PATH.ERROR_LOG,
        component: ErrorLog,
    },
    {
        path: ROUTE_PATH.RESTORE_RESULT,
        component: RestoreResult,
    },
    {
        path: ROUTE_PATH.PERMISSIONS,
        component: Permissions,
    },
];
