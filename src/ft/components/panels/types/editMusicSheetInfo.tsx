import { exists, unlink, writeFile } from '@dr.pogodin/react-native-fs';
import AppBar from '@ft/base/appBar';
import Image from '@ft/base/image';
import Input from '@ft/base/input';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import PanelFullscreen from '@ft/components/panels/base/panelFullscreen';
import { hidePanel } from '@ft/components/panels/usePanel';
import { useI18N } from '@ft/i18n';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import pathConst from '@ft/tokens/pathConst';
import { fontSizeConst } from '@ft/tokens/uiConst';
import { readAsStringAsync } from '@ft/utils/fileSystemShim';
import { addFileScheme, addRandomHash } from '@ft/utils/fileUtils';
import { launchImageLibrary } from '@ft/utils/imagePicker';
import { errorLog } from '@ft/utils/log';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useMemo, useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';

import MusicSheet from '@/compat/musicSheet';

interface IEditSheetDetailProps {
    musicSheet: IMusic.IMusicSheetItem;
}

export default function EditMusicSheetInfo(props: IEditSheetDetailProps) {
    const { musicSheet } = props;
    const palette = useConceptPalette();
    // 尺寸/边框宽度是静态的，进 StyleSheet；只有下划线颜色随主题色板变
    const titleInputColor = useMemo(
        () => ({ borderBottomColor: palette.text }),
        [palette.text],
    );
    const { t } = useI18N();

    const [coverImg, setCoverImg] = useState(musicSheet?.coverImg);
    const [title, setTitle] = useState(musicSheet?.title);
    const [submitting, setSubmitting] = useState(false);

    const onChangeCoverPress = async () => {
        try {
            const result = await launchImageLibrary({
                mediaType: 'photo',
            });
            const uri = result.assets?.[0]?.uri;
            if (!uri) {
                return;
            }
            setCoverImg(uri);
        } catch (e) {
            errorLog('歌单信息操作失败', e);
        }
    };

    function onTitleChange(_: string) {
        setTitle(_);
    }

    async function onConfirm() {
        // 防连点：写库 + 拷封面图是异步的，双击会写两遍
        if (submitting) {
            return;
        }
        // 判断是否相同
        if (coverImg === musicSheet?.coverImg && title === musicSheet?.title) {
            hidePanel();
            return;
        }

        let newCoverImg = coverImg;
        if (coverImg && coverImg !== musicSheet?.coverImg) {
            newCoverImg = addFileScheme(
                `${pathConst.dataPath}sheet${musicSheet.id}${coverImg.substring(
                    coverImg.lastIndexOf('.'),
                )}`,
            );
            try {
                if (await exists(newCoverImg)) {
                    await unlink(newCoverImg);
                }

                // Copy
                const rawImage = await readAsStringAsync(coverImg, {
                    encoding: 'base64',
                });
                await writeFile(newCoverImg, rawImage, 'base64');
            } catch (e) {
                errorLog('歌单信息操作失败', e);
            }
        }
        let _title = title;
        if (!_title?.length) {
            _title = musicSheet.title;
        }
        // 更新歌单信息：成功才关面板，失败留在原地，用户可以改完再点一次
        setSubmitting(true);
        try {
            await MusicSheet.updateMusicSheetBase(musicSheet.id, {
                coverImg: newCoverImg ? addRandomHash(newCoverImg) : undefined,
                title: _title,
            });
            Toast.success(t('panel.editMusicSheetInfo.toast.updateSuccess'));
            hidePanel();
        } catch (e) {
            Toast.warn(t('panel.editMusicSheetInfo.toast.updateFail'));
            errorLog('歌单信息保存失败', e);
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <PanelFullscreen>
            <VerticalSafeAreaView style={globalStyle.fwflex1}>
                <AppBar onBackPress={hidePanel} withStatusBar>
                    {t('panel.editMusicSheetInfo.title')}
                </AppBar>
                <View style={style.row}>
                    <ThemeText>{t('common.cover')}</ThemeText>
                    <TouchableOpacity
                        onPress={onChangeCoverPress}
                        onLongPress={() => {
                            setCoverImg(undefined);
                        }}
                    >
                        <Image
                            style={style.coverImg}
                            uri={coverImg}
                            emptySrc={ImgAsset.albumDefault}
                        />
                    </TouchableOpacity>
                </View>
                <View style={style.row}>
                    <ThemeText>
                        {t('panel.editMusicSheetInfo.sheetName')}
                    </ThemeText>
                    <Input
                        numberOfLines={1}
                        textAlign="right"
                        value={title}
                        hasHorizontalPadding={false}
                        onChangeText={onTitleChange}
                        style={[style.titleInput, titleInputColor]}
                    />
                </View>
                <TouchableOpacity
                    activeOpacity={0.6}
                    disabled={submitting}
                    onPress={onConfirm}
                    style={[
                        { backgroundColor: palette.accent },
                        style.button,
                        submitting ? style.buttonDisabled : null,
                    ]}
                >
                    <ThemeText color={palette.onAccent}>
                        {t('common.confirm')}
                    </ThemeText>
                </TouchableOpacity>
            </VerticalSafeAreaView>
        </PanelFullscreen>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        row: {
            marginTop: rpx(28),
            height: rpx(120),
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            paddingBottom: rpx(12),
            paddingHorizontal: rpx(24),
        },
        titleInput: {
            height: fontSizeConst.content * 2.5,
            width: '50%',
            borderBottomWidth: 1,
            includeFontPadding: false,
        },
        coverImg: {
            width: rpx(100),
            height: rpx(100),
            borderRadius: rpx(28),
        },
        button: {
            marginHorizontal: rpx(24),
            borderRadius: rpx(8),
            height: rpx(72),
            marginTop: rpx(24),
            justifyContent: 'center',
            alignItems: 'center',
        },
        buttonDisabled: {
            opacity: 0.6,
        },
    }),
);
