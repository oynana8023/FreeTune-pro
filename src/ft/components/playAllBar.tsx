import Icon from '@ft/base/icon';
import IconButton from '@ft/base/iconButton';
import ThemeText from '@ft/base/themeText';
import { showPanel } from '@ft/components/panels/usePanel';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MusicRepeatMode } from '@ft/tokens/repeatModeConst';
import { iconSizeConst } from '@ft/tokens/uiConst';
import { hapticSuccess, hapticTap } from '@ft/utils/haptics';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import MusicSheet, { useSheetIsStarred } from '@/compat/musicSheet';
import TrackPlayer from '@/compat/trackPlayer';

interface IProps {
    musicList: IMusic.IMusicItem[] | null;
    canStar?: boolean;
    musicSheet?: IMusic.IMusicSheetItem | null;
    /**
     * 分页歌单：点「播放全部」时先拉完剩余页。
     * 不传则沿用 musicList（本地歌单本来就整表在内存里）。
     */
    ensureFullList?: () => Promise<IMusic.IMusicItem[]>;
}
export default function (props: IProps) {
    const { musicList, canStar, musicSheet, ensureFullList } = props;

    const sheetName = musicSheet?.title;
    const sheetId = musicSheet?.id;

    const palette = useConceptPalette();
    const navigate = useNavigate();
    const { t } = useI18N();

    const starred = useSheetIsStarred(musicSheet);
    /** 空列表：加入歌单 / 批量编辑 / 播放全部均禁用，避免传空数组 */
    const isEmpty = !musicList || musicList.length === 0;

    return (
        <View style={style.topWrapper}>
            <Pressable
                hitSlop={8}
                disabled={isEmpty}
                accessibilityRole="button"
                accessibilityLabel={t('playAllBar.title')}
                accessibilityState={{ disabled: isEmpty }}
                style={({ pressed }) => [
                    style.playAll,
                    { opacity: isEmpty ? 0.4 : pressed ? 0.6 : 1 },
                ]}
                onPress={async () => {
                    // 分页歌单：先补齐剩余页，否则队列只有「已经翻出来的那些」
                    const full = ensureFullList
                        ? await ensureFullList().catch(() => musicList)
                        : musicList;
                    const list = (full ?? musicList ?? []).filter(Boolean);
                    if (!list.length) {
                        return;
                    }
                    let defaultPlayMusic = list[0];
                    if (
                        String(TrackPlayer.repeatMode) ===
                        MusicRepeatMode.SHUFFLE
                    ) {
                        defaultPlayMusic =
                            list[Math.floor(Math.random() * list.length)];
                    }
                    if (defaultPlayMusic) {
                        TrackPlayer.playWithReplacePlayList(
                            defaultPlayMusic,
                            list,
                        );
                    }
                }}
            >
                <Icon
                    name="play-circle"
                    style={style.playAllIcon}
                    size={iconSizeConst.normal}
                    color={palette.text}
                />
                <ThemeText fontWeight="bold">{t('playAllBar.title')}</ThemeText>
            </Pressable>
            {canStar && musicSheet ? (
                <IconButton
                    name={starred ? 'heart' : 'heart-outline'}
                    accessibilityLabel={t(
                        starred ? 'toast.hasUnstarred' : 'toast.hasStarred',
                    )}
                    sizeType={'normal'}
                    color={starred ? palette.accent : undefined}
                    style={style.optionButton}
                    onPress={async () => {
                        // 收藏是「有结果」的动作：给一次确认式反馈，取消收藏用轻触
                        if (!starred) {
                            hapticSuccess();
                            MusicSheet.starMusicSheet(musicSheet);
                            Toast.success(t('toast.hasStarred'));
                        } else {
                            hapticTap();
                            MusicSheet.unstarMusicSheet(musicSheet);
                            Toast.success(t('toast.hasUnstarred'));
                        }
                    }}
                />
            ) : null}
            <IconButton
                name="folder-plus"
                sizeType={'normal'}
                disabled={isEmpty}
                style={style.optionButton}
                onPress={async () => {
                    showPanel('AddToMusicSheet', {
                        musicItem: musicList ?? [],
                        newSheetDefaultName: sheetName,
                    });
                }}
            />
            <IconButton
                name="pencil-square"
                sizeType={'normal'}
                disabled={isEmpty}
                style={style.optionButton}
                onPress={async () => {
                    navigate(ROUTE_PATH.MUSIC_LIST_EDITOR, {
                        musicList: musicList,
                        musicSheet: {
                            title: sheetName,
                            id: sheetId,
                        },
                    });
                }}
            />
        </View>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        /** playall */
        topWrapper: {
            height: rpx(84),
            paddingHorizontal: rpx(24),
            flexDirection: 'row',
            alignItems: 'center',
        },
        playAll: {
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
        },
        playAllIcon: {
            marginRight: rpx(12),
        },
        optionButton: {
            marginLeft: rpx(36),
        },
    }),
);
