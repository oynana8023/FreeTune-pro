declare namespace IArtist {
    export interface IArtistItemBase extends ICommon.IMediaBase {
        name: string;
        id: string;
        fans?: number;
        description?: string;
        platform: string;
        avatar: string;
        worksNum: number;
        /** 地区：港/台/日/美/韩/内地等，二期由插件下发，缺省不参与分类 */
        region?: string;
        /** 来源插件 hash：跨源混排时按条目反查插件，回退详情路由 pluginHash */
        sourceHash?: string;
    }
    export interface IArtistItem extends IArtistItemBase {
        musicList: IMusic.IMusicItemBase;
        albumList: IAlbum.IAlbumItemBase;
        [k: string]: any;
    }

    /** 歌手页的作品 Tab 维度：歌曲 / 专辑（写真为独立聚合 Tab，不在作品协议内） */
    export type ArtistMediaType = 'music' | 'album';

    /** 歌手页全部 Tab 键：作品维度 + 写真 */
    export type ArtistTab = ArtistMediaType | 'photo';

    /** 歌手墙列表分类选项（二期接歌手榜后消费；一期插件可忽略） */
    export interface ArtistListOptions {
        /** 地区：港/台/日/美/韩/内地等 */
        region?: string;
        /** 关键词（一期关键词池轮换用） */
        keyword?: string;
    }
}
