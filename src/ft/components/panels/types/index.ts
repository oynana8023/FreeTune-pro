import AddToMusicSheet from "./addToMusicSheet";
import AssociateLrc from "./associateLrc";
import ColorPicker from "./colorPicker";
import CreateMusicSheet from "./createMusicSheet";
import DesktopLyricStyle from "./desktopLyricStyle";
import EditMusicSheetInfo from "./editMusicSheetInfo";
import Equalizer from "./equalizer";
import ImageViewer from "./imageViewer";
import ImportMusicSheet from "./importMusicSheet";
import LyricSettings from "./lyricSettings";
import MusicComment from "./musicComment";
import MusicItemLyricOptions from "./musicItemLyricOptions";
import MusicItemOptions from "./musicItemOptions";
import MusicQuality from "./musicQuality";
import PlayList from "./playList";
import PlaylistEditor from "./playlistEditor";
import PlayRate from "./playRate";
import SearchLrc from "./searchLrc";
import SetFontSize from "./setFontSize";
import SetLyricOffset from "./setLyricOffset";
import SetUserVariables from "./setUserVariables";
import SharePoster from "./sharePoster";
import SheetTags from "./sheetTags";
import SimpleInput from "./simpleInput";
import SimpleSelect from "./simpleSelect";
import TimingClose from "./timingClose";

export default {
    /** 加入歌单 */
    AddToMusicSheet,
    /** 歌曲选项 */
    MusicItemOptions,
    /** 新建歌单 */
    CreateMusicSheet,
    /** 导入歌单 */
    ImportMusicSheet,
    /** 当前播放列表 */
    PlayList: PlayList,
    /** 分享海报 */
    SharePoster,
    /** 歌单集合批量管理 */
    PlaylistEditor,
    /** 关联歌词 */
    AssociateLrc,
    /** 简单的输入 */
    SimpleInput,
    /** 定时关闭 */
    TimingClose,
    /** 音质选择 */
    MusicQuality,
    /** 播放速度 */
    PlayRate,
    /** 歌单tag */
    SheetTags,
    /** 搜索歌词 */
    SearchLrc,
    /** 简单的选择 */
    SimpleSelect,
    /** 颜色选择器 */
    ColorPicker,
    /** 设置插件用户变量 */
    SetUserVariables,
    /** 设置字体 */
    SetFontSize,
    /** 设置歌词偏移 */
    SetLyricOffset,
    /** 图片阅读器 */
    ImageViewer,
    /** 音乐评论 */
    MusicComment,
    MusicItemLyricOptions,
    EditMusicSheetInfo,
    /** 歌词设置（新布局 6 宫格） */
    LyricSettings,
    /** 桌面歌词样式设置 */
    DesktopLyricStyle,
    /** 均衡器 */
    Equalizer,
};
