import Icon from '@ft/base/icon';
import { hidePanel, showPanel } from '@ft/components/panels/usePanel';
import lyricManager, { useLyricState } from '@ft/core/lyricManager';
import useColors from '@ft/hooks/useColors';
import useOrientation from '@ft/hooks/useOrientation';
import i18n from '@ft/i18n';
import TranslationIcon from '@ft/icons/translation.svg';
import usePlayerForeground from '@ft/pages/musicDetail/hooks/usePlayerForeground';
import { iconSizeConst } from '@ft/tokens/uiConst';
import PersistStatus from '@ft/utils/persistStatus';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import Config, { useAppConfig } from '@/compat/appConfig';
import TrackPlayer from '@/compat/trackPlayer';

import HeartIcon from '../heartIcon';

interface ILyricOperationsProps {
    scrollToCurrentLrcItem: () => void;
}

export default function LyricOperations(props: ILyricOperationsProps) {
    const { scrollToCurrentLrcItem } = props;

    const detailFontSize = useAppConfig('lyric.detailFontSize');

    const { hasTranslation } = useLyricState();
    const showTranslation = PersistStatus.useValue(
        'lyric.showTranslation',
        false,
    );
    const colors = useColors();
    const fg = usePlayerForeground();
    const orientation = useOrientation();

    return (
        <View style={styles.container}>
            {orientation === 'vertical' ? <HeartIcon /> : null}
            <Icon
                name="font-size"
                size={iconSizeConst.normal}
                color={fg.primary}
                onPress={() => {
                    showPanel('SetFontSize', {
                        defaultSelect: detailFontSize ?? 1,
                        onSelectChange(value: number) {
                            PersistStatus.set('lyric.detailFontSize', value);
                            scrollToCurrentLrcItem();
                        },
                    });
                }}
            />
            <Icon
                name="arrows-left-right"
                size={iconSizeConst.normal}
                color={fg.primary}
                onPress={() => {
                    const currentMusicItem = TrackPlayer.currentMusic;

                    if (currentMusicItem) {
                        showPanel('SetLyricOffset', {
                            musicItem: currentMusicItem,
                            onSubmit(offset: number) {
                                lyricManager.updateLyricOffset(
                                    currentMusicItem,
                                    offset,
                                );
                                scrollToCurrentLrcItem();
                                hidePanel();
                            },
                        });
                    }
                }}
            />

            <Icon
                name="magnifying-glass"
                size={iconSizeConst.normal}
                color={fg.primary}
                onPress={() => {
                    const currentMusic = TrackPlayer.currentMusic;
                    if (!currentMusic) {
                        return;
                    }
                    // 与歌曲「更多」菜单保持一致：按设置的关联方式打开对应面板
                    if (
                        Config.getConfig('basic.associateLyricType') === 'input'
                    ) {
                        showPanel('AssociateLrc', {
                            musicItem: currentMusic,
                        });
                    } else {
                        showPanel('SearchLrc', {
                            musicItem: currentMusic,
                        });
                    }
                }}
            />
            <TranslationIcon
                width={iconSizeConst.normal}
                height={iconSizeConst.normal}
                opacity={!hasTranslation ? 0.2 : showTranslation ? 1 : 0.5}
                color={
                    showTranslation && hasTranslation
                        ? colors.primary
                        : fg.primary
                }
                // style={}
                onPress={() => {
                    if (!hasTranslation) {
                        Toast.warn(i18n.t('toast.noTranslation'));
                        return;
                    }

                    PersistStatus.set(
                        'lyric.showTranslation',
                        !showTranslation,
                    );
                    scrollToCurrentLrcItem();
                }}
            />
            <Icon
                name="ellipsis-vertical"
                size={iconSizeConst.normal}
                color={fg.primary}
                onPress={() => {
                    const currentMusic = TrackPlayer.currentMusic;
                    if (currentMusic) {
                        showPanel('MusicItemLyricOptions', {
                            musicItem: currentMusic,
                        });
                    }
                }}
            />
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            height: rpx(80),
            marginBottom: rpx(24),
            width: '100%',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-around',
        },
    }),
);
