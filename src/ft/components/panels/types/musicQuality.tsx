import Divider from '@ft/base/divider';
import Icon from '@ft/base/icon';
import ThemeText from '@ft/base/themeText';
import PanelBase from '@ft/components/panels/base/panelBase';
import PanelHeader from '@ft/components/panels/base/panelHeader';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { sizeFormatter } from '@ft/utils/fileUtils';
import { qualityKeys, qualityText } from '@ft/utils/qualities';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { Fragment } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMusicQuality } from '@/compat/trackPlayer';

import { hidePanel } from '../usePanel';

interface IMusicQualityProps {
    type?: 'play' | 'download';
    /** 歌曲信息 */
    musicItem: IMusic.IMusicItem;
    /** 点击回调；返回 false 表示切换失败，面板会给出提示 */
    onQualityPress: (
        quality: IMusic.IQualityKey,
        musicItem: IMusic.IMusicItem,
    ) => boolean | void | Promise<boolean | void>;
}

export default function MusicQuality(props: IMusicQualityProps) {
    const safeAreaInsets = useSafeAreaInsets();
    const i18n = useI18N();
    const palette = useConceptPalette();
    // 播放场景标记当前生效音质；下载场景不使用
    const currentQuality = useMusicQuality();

    const { musicItem, onQualityPress, type = 'play' } = props ?? {};

    return (
        <PanelBase
            height={rpx(520)}
            renderBody={() => (
                <>
                    <PanelHeader
                        title={i18n.t('panel.musicQuality.title', {
                            type:
                                type === 'play'
                                    ? i18n.t('common.play')
                                    : i18n.t('common.download'),
                        })}
                        hideButtons
                    />
                    <Divider />

                    <ScrollView
                        style={[
                            style.body,
                            {
                                marginBottom: safeAreaInsets.bottom,
                            },
                        ]}
                    >
                        {qualityKeys.map(key => {
                            const isCurrent =
                                type === 'play' && key === currentQuality;
                            return (
                                <Fragment key={`frag-${key}`}>
                                    <Pressable
                                        hitSlop={8}
                                        key={`btn-${key}`}
                                        accessibilityRole="button"
                                        accessibilityState={{
                                            selected: isCurrent,
                                        }}
                                        style={style.item}
                                        onPress={async () => {
                                            hidePanel();
                                            const result = await onQualityPress(
                                                key,
                                                musicItem,
                                            );
                                            if (result === false) {
                                                Toast.warn(
                                                    i18n.t(
                                                        'toast.currentQualityNotAvailableForCurrentMusic',
                                                    ),
                                                );
                                            }
                                        }}
                                    >
                                        <ThemeText
                                            color={
                                                isCurrent
                                                    ? palette.accent
                                                    : undefined
                                            }
                                            fontWeight={
                                                isCurrent ? 'bold' : undefined
                                            }
                                        >
                                            {i18n.t(qualityText[key])}{' '}
                                            {musicItem.qualities?.[key]?.size
                                                ? `(${sizeFormatter(
                                                      musicItem.qualities[key]
                                                          .size!,
                                                  )})`
                                                : ''}
                                        </ThemeText>
                                        {isCurrent && (
                                            <Icon
                                                name="check"
                                                color={palette.accent}
                                                size={rpx(32)}
                                            />
                                        )}
                                    </Pressable>
                                </Fragment>
                            );
                        })}
                    </ScrollView>
                </>
            )}
        />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        header: {
            width: rpx(750),
            flexDirection: 'row',
            padding: rpx(24),
        },
        body: {
            flex: 1,
            paddingHorizontal: rpx(24),
        },
        item: {
            height: rpx(96),
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
        },
    }),
);
