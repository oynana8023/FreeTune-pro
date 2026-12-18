import FastImage from '@ft/base/fastImage';
import { IIconName } from '@ft/base/icon';
import ListItem from '@ft/base/listItem';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import PanelBase from '@ft/components/panels/base/panelBase';
import LocalMusicSheet from '@ft/core/localMusicSheet';
import lyricManager from '@ft/core/lyricManager';
import mediaCache from '@ft/core/mediaCache';
import musicHistory from '@ft/core/musicHistory';
import { hasMvSupport, listMusicMVs } from '@ft/core/mv';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { localMusicSheetId, musicHistorySheetId } from '@ft/tokens/commonConst';
import { iconSizeConst } from '@ft/tokens/uiConst';
import { getMediaExtraProperty } from '@ft/utils/mediaExtra';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React from 'react';
import { SectionList, Share, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Config from '@/compat/appConfig';
import MusicSheet from '@/compat/musicSheet';
import pluginManager from '@/compat/pluginManager';
import TrackPlayer from '@/compat/trackPlayer';
import { download } from '@/core/download';

import { hidePanel, showPanel } from '../usePanel';

import type { QualityKey } from '@/types';
import type { ILanguageData } from '@ft/types/core/i18n';

interface IMusicItemOptionsProps {
    /** 歌曲信息 */
    musicItem: IMusic.IMusicItem;
    /** 歌曲所在歌单 */
    musicSheet?: IMusic.IMusicSheetItem;
    /** 来源 */
    from?: string;
}

type MenuGroup =
    | 'relate'
    | 'queue'
    | 'download'
    | 'share'
    | 'lyric'
    | 'setting'
    | 'cache';

interface IOption {
    group: MenuGroup;
    icon: IIconName;
    title: string;
    onPress?: () => void;
    show?: boolean;
}

/** 分组顺序与 i18n 标题键；空分组自动隐藏 */
const GROUP_ORDER: { key: MenuGroup; titleKey: keyof ILanguageData }[] = [
    { key: 'relate', titleKey: 'panel.musicItemOptions.groupRelate' },
    { key: 'queue', titleKey: 'panel.musicItemOptions.groupQueue' },
    { key: 'download', titleKey: 'panel.musicItemOptions.groupDownload' },
    { key: 'share', titleKey: 'panel.musicItemOptions.groupShare' },
    { key: 'lyric', titleKey: 'panel.musicItemOptions.groupLyric' },
    { key: 'setting', titleKey: 'panel.musicItemOptions.groupSetting' },
    { key: 'cache', titleKey: 'panel.musicItemOptions.groupCache' },
];

export default function MusicItemOptions(props: IMusicItemOptionsProps) {
    const { musicItem, musicSheet, from } = props ?? {};
    const { t } = useI18N();
    const navigate = useNavigate();

    const safeAreaInsets = useSafeAreaInsets();

    const downloaded = LocalMusicSheet.isLocalMusic(musicItem);
    const associatedLrc = getMediaExtraProperty(musicItem, 'associatedLrc');

    /*
     * MV 入口：只在音源支持 MV 两个扩展方法时出现。
     *
     * 以前这里靠 getMusicInfo 的 mvid 做门控，但音源返回的 mvid 经常是 0
     * （接口不下发 mvid），入口就直接消失了 —— 用户表现为「根本找不到 MV」。
     * 现在入口按「音源能力」判定，点击时才真去查；查不到再给明确提示。
     */
    const mvSupported = hasMvSupport(musicItem);
    const openMv = async () => {
        hidePanel();
        // listMusicMVs 内部已先解析 mvid（有就直接对版构造，没有才走严格标题搜索）
        const list = await listMusicMVs(musicItem, 1);
        const first = list[0];
        if (!first) {
            Toast.warn(t('mv.notFoundHint'));
            return;
        }
        navigate(ROUTE_PATH.MV_DETAIL, { mvItem: first, musicItem });
    };

    // 搜索某个歌手 / 专辑：跳到搜索页自动带关键词并定位到对应标签
    const searchMedia = (keyword: string, type: ICommon.SupportMediaType) => {
        if (!keyword) return;
        hidePanel();
        navigate(ROUTE_PATH.SEARCH_PAGE, { keyword, type });
    };
    // 歌手字段可能是数组或多个歌手（如「王以太、艾热 AIR」），取第一个更利于命中
    const firstArtist =
        String(musicItem?.artist ?? '')
            .split(/[、,，/]/)[0]
            ?.trim() ?? '';

    const options: IOption[] = [
        {
            group: 'relate',
            icon: 'user',
            show: !!firstArtist,
            title: t('panel.musicItemOptions.author', {
                artist: musicItem.artist,
            }),
            onPress: () => searchMedia(firstArtist, 'artist'),
        },
        {
            group: 'relate',
            icon: 'album-outline',
            show: !!musicItem.album,
            title: t('panel.musicItemOptions.album', {
                album: musicItem.album,
            }),
            onPress: () => searchMedia(String(musicItem.album), 'album'),
        },
        {
            group: 'queue',
            icon: 'motion-play',
            title: t('musicListEditor.addToNextPlay'),
            onPress: () => {
                TrackPlayer.addNext(musicItem);
                hidePanel();
            },
        },
        {
            group: 'queue',
            icon: 'folder-plus',
            title: t('musicListEditor.addToSheet'),
            onPress: () => {
                showPanel('AddToMusicSheet', { musicItem });
            },
        },
        {
            group: 'download',
            icon: 'arrow-down-tray',
            title: t('common.download'),
            show: !downloaded,
            onPress: async () => {
                showPanel('MusicQuality', {
                    musicItem,
                    type: 'download',
                    async onQualityPress(quality: IMusic.IQualityKey) {
                        download.enqueue([musicItem], quality);
                    },
                });
            },
        },
        {
            group: 'download',
            icon: 'check-circle-outline',
            title: t('panel.musicItemOptions.downloaded'),
            show: !!downloaded,
        },
        {
            group: 'relate',
            icon: 'play',
            show: mvSupported,
            title: t('panel.musicItemOptions.playMv'),
            onPress: openMv,
        },
        {
            group: 'share',
            icon: 'share',
            title: t('panel.musicItemOptions.shareSong'),
            onPress: () => {
                // 系统分享只带歌名/歌手，不拼平台链接，避免把用户引到站外
                hidePanel();
                void Share.share({
                    title: musicItem.title,
                    message: `${musicItem.title} - ${musicItem.artist ?? ''}`,
                }).catch(() => undefined);
            },
        },
        {
            group: 'share',
            icon: 'album-outline',
            title: t('panel.musicItemOptions.sharePoster'),
            onPress: () => {
                // 必须先收面板：海报页是不透明全屏页，面板留在上面会盖住它，
                // 用户点「保存/分享」时被挡住的正是这些按钮（真机上就是这么撞上的）
                hidePanel();
                navigate(ROUTE_PATH.POSTER_EDITOR, { musicItem });
            },
        },
        {
            group: 'queue',
            icon: 'trash-outline',
            title: t('common.delete'),
            show: !!musicSheet,
            onPress: async () => {
                if (musicSheet?.id === localMusicSheetId) {
                    await LocalMusicSheet.removeMusic(musicItem);
                } else if (musicSheet?.id === musicHistorySheetId) {
                    await musicHistory.removeMusic(musicItem);
                } else {
                    await MusicSheet.removeMusic(musicSheet!.id, musicItem);
                }
                Toast.success(t('toast.deleteSuccess'));
                hidePanel();
            },
        },
        {
            group: 'download',
            icon: 'trash-outline',
            title: t('panel.musicItemOptions.deleteLocalDownload'),
            show: !!downloaded,
            onPress: () => {
                showDialog('SimpleDialog', {
                    title: t('panel.musicItemOptions.deleteLocalDownload'),
                    content: t(
                        'panel.musicItemOptions.deleteLocalDownloadConfirm',
                    ),
                    async onOk() {
                        try {
                            await LocalMusicSheet.removeMusic(musicItem, true);
                            Toast.success(t('toast.deleteSuccess'));
                        } catch (e: unknown) {
                            Toast.warn(
                                `${t('panel.musicItemOptions.deleteFailed')} ${
                                    (e as Error | undefined)?.message ?? e
                                }`,
                            );
                        }
                    },
                });
                hidePanel();
            },
        },
        {
            group: 'relate',
            icon: 'chat-bubble-oval-left-ellipsis',
            title: t('panel.musicItemOptions.readComment'),
            show: !!pluginManager
                .getByMedia(musicItem)
                ?.supportedMethods.has('getMusicComments'),
            onPress: () => {
                if (!musicItem) {
                    return;
                }
                hidePanel();
                navigate(ROUTE_PATH.MUSIC_COMMENTS, { musicItem });
            },
        },
        {
            group: 'lyric',
            icon: 'link',
            title: associatedLrc
                ? t('panel.musicItemOptions.associatedLyric', {
                      platform: associatedLrc.platform,
                      id: associatedLrc.id,
                  })
                : t('panel.musicItemOptions.associateLyric'),
            onPress: async () => {
                if (Config.getConfig('basic.associateLyricType') === 'input') {
                    showPanel('AssociateLrc', {
                        musicItem,
                    });
                } else {
                    showPanel('SearchLrc', {
                        musicItem,
                    });
                }
            },
        },
        {
            group: 'lyric',
            icon: 'link-slash',
            title: t('panel.musicItemOptions.unassociateLyric'),
            show: !!associatedLrc,
            onPress: async () => {
                lyricManager.unassociateLyric(musicItem);
                Toast.success(
                    t('panel.musicItemOptions.unassociateLyricSuccess'),
                );
                hidePanel();
            },
        },
        {
            group: 'setting',
            icon: 'alarm-outline',
            title: t('panel.musicItemOptions.timingClose'),
            show: from === ROUTE_PATH.MUSIC_DETAIL,
            onPress: () => {
                showPanel('TimingClose');
            },
        },
        {
            group: 'setting',
            icon: 'strategy',
            title: t('panel.musicQuality.title', { type: t('common.play') }),
            show: from === ROUTE_PATH.MUSIC_DETAIL,
            onPress: () => {
                showPanel('MusicQuality', {
                    musicItem,
                    async onQualityPress(quality: QualityKey) {
                        return TrackPlayer.changeQuality(quality);
                    },
                });
            },
        },
        {
            group: 'setting',
            icon: 'play-circle-outline',
            title: t('panel.playRate.title'),
            show: from === ROUTE_PATH.MUSIC_DETAIL,
            onPress: () => showPanel('PlayRate'),
        },
        {
            group: 'cache',
            icon: 'archive-box-x-mark',
            title: t('panel.musicItemOptions.clearPluginCache'),
            onPress: () => {
                mediaCache.removeMediaCache(musicItem);
                Toast.success(t('panel.musicItemOptions.cacheCleared'));
            },
        },
    ];

    // 按分组聚合：先过滤 show:false（横屏两列留空行会占半格、顶出可视区），
    // 空分组整段隐藏；分组标题跨整行渲染。
    const sections = GROUP_ORDER.map(g => ({
        title: t(g.titleKey),
        data: options.filter(o => o.group === g.key && o.show !== false),
    })).filter(s => s.data.length);

    return (
        <PanelBase
            renderBody={() => (
                <>
                    <View style={style.header}>
                        <FastImage
                            style={style.artwork}
                            source={musicItem?.artwork}
                            placeholderSource={ImgAsset.albumDefault}
                        />
                        <View style={style.content}>
                            <ThemeText numberOfLines={2} style={style.title}>
                                {musicItem?.title}
                            </ThemeText>
                            <ThemeText
                                fontColor="textSecondary"
                                numberOfLines={2}
                                fontSize="description"
                            >
                                {musicItem?.artist}{' '}
                                {musicItem?.album ? `- ${musicItem.album}` : ''}
                            </ThemeText>
                        </View>
                    </View>
                    <View style={style.wrapper}>
                        <SectionList
                            sections={sections}
                            ListFooterComponent={<View style={style.footer} />}
                            style={[
                                style.listWrapper,
                                {
                                    marginBottom: safeAreaInsets.bottom,
                                },
                            ]}
                            keyExtractor={_ => _.title}
                            renderSectionHeader={({ section }) => (
                                <View style={style.groupHeader}>
                                    <ThemeText
                                        fontColor="textSecondary"
                                        fontSize="description"
                                        fontWeight="bold"
                                    >
                                        {section.title}
                                    </ThemeText>
                                </View>
                            )}
                            renderItem={({ item }) => (
                                <ListItem
                                    withHorizontalPadding
                                    heightType="small"
                                    onPress={item.onPress}
                                >
                                    <ListItem.ListItemIcon
                                        width={rpx(48)}
                                        icon={item.icon}
                                        iconSize={iconSizeConst.light}
                                    />
                                    <ListItem.Content title={item.title} />
                                </ListItem>
                            )}
                        />
                    </View>
                </>
            )}
        />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            width: rpx(750),
            flex: 1,
        },
        header: {
            width: rpx(750),
            height: rpx(200),
            flexDirection: 'row',
            padding: rpx(24),
        },
        listWrapper: {
            paddingTop: rpx(12),
        },
        groupHeader: {
            paddingHorizontal: rpx(24),
            paddingTop: rpx(16),
            paddingBottom: rpx(6),
        },
        artwork: {
            width: rpx(140),
            height: rpx(140),
            borderRadius: rpx(16),
        },
        content: {
            marginLeft: rpx(36),
            width: rpx(526),
            height: rpx(140),
            justifyContent: 'space-around',
        },
        title: {
            paddingRight: rpx(24),
        },
        footer: {
            width: rpx(750),
            height: rpx(30),
        },
    }),
);
