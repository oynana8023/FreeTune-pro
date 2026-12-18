import PanelBase from '@ft/components/panels/base/panelBase';
import PanelHeader from '@ft/components/panels/base/panelHeader';
import lyricManager from '@ft/core/lyricManager';
import mediaCache from '@ft/core/mediaCache';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { APP_FONT_FAMILY } from '@ft/tokens/font';
import { fontSizeConst } from '@ft/tokens/uiConst';
import { errorLog } from '@ft/utils/log';
import { parseMediaUniqueKey } from '@ft/utils/mediaUtils';
import rpx, { vmax, responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import * as Clipboard from 'expo-clipboard';
import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { TextInput } from 'react-native-gesture-handler';

import { hidePanel } from '../usePanel';

interface INewMusicSheetProps {
    musicItem: IMusic.IMusicItem;
}

export default function AssociateLrc(props: INewMusicSheetProps) {
    const { musicItem } = props;

    const [input, setInput] = useState('');
    const palette = useConceptPalette();
    const { t } = useI18N();

    return (
        <PanelBase
            keyboardAvoidBehavior="height"
            height={vmax(46)}
            renderBody={() => (
                <>
                    <PanelHeader
                        title={t('panel.associateLrc.title')}
                        onCancel={hidePanel}
                        onOk={async () => {
                            const inputValue =
                                input ?? (await Clipboard.getStringAsync());
                            if (inputValue) {
                                try {
                                    const targetMedia = parseMediaUniqueKey(
                                        inputValue.trim(),
                                    );
                                    // 目标也要写进去
                                    const targetCache =
                                        mediaCache.getMediaCache(targetMedia);
                                    if (!targetCache) {
                                        Toast.warn(
                                            t(
                                                'panel.associateLrc.targetExpired',
                                            ),
                                        );
                                        throw new Error('CLIPBOARD TIMEOUT');
                                    }

                                    lyricManager.associateLyric(musicItem, {
                                        ...targetMedia,
                                        ...targetCache,
                                    });
                                    Toast.success(
                                        t('panel.associateLrc.toast.success'),
                                    );
                                    hidePanel();
                                } catch (e: unknown) {
                                    if (
                                        !(
                                            e instanceof Error &&
                                            e.message === 'CLIPBOARD TIMEOUT'
                                        )
                                    ) {
                                        Toast.warn(
                                            t('panel.associateLrc.toast.fail'),
                                        );
                                    }
                                    errorLog(
                                        '关联歌词失败',
                                        e instanceof Error
                                            ? e.message
                                            : String(e),
                                    );
                                }
                            } else {
                                lyricManager.unassociateLyric(musicItem);
                                Toast.success(
                                    t('panel.associateLrc.toast.unlinkSuccess'),
                                );
                                hidePanel();
                            }
                        }}
                    />

                    <TextInput
                        value={input}
                        onChangeText={_ => {
                            setInput(_);
                        }}
                        style={[
                            style.input,
                            {
                                color: palette.text,
                                backgroundColor: palette.surfaceMuted,
                                fontFamily: APP_FONT_FAMILY,
                            },
                        ]}
                        placeholderTextColor={palette.textTertiary}
                        placeholder={t('panel.associateLrc.inputPlaceholder')}
                        maxLength={80}
                    />
                </>
            )}
        />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        opeartions: {
            width: rpx(750),
            paddingHorizontal: rpx(24),
            flexDirection: 'row',
            height: rpx(100),
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        input: {
            margin: rpx(24),
            borderRadius: rpx(12),
            fontSize: fontSizeConst.content,
            lineHeight: fontSizeConst.content * 1.5,
            padding: rpx(12),
        },
    }),
);
