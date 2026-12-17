/**
 * 海报底图选择页（海报流程的第三级页面：播放页/歌词页 → 海报页 → 底图选择）
 *
 * 自动拉当前歌手的写真/专辑封面/头像（网易云有 1v1 写真，其它源是头像兜底），
 * 点一张即写回海报草稿并返回。用户不需要自己搜索。
 */
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import FastImage from '@ft/base/fastImage';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import { getArtistImages } from '@ft/core/artistImages';
import { writePosterDraft, songKeyOf } from '@ft/core/posterDraft';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { useParams } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { useNavigation } from '@react-navigation/native';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    ScrollView,
    StyleSheet,
    View,
} from 'react-native';

export default function PosterImagePicker() {
    const { musicItem } = useParams<'poster-image'>();
    const navigation = useNavigation<any>();
    const { t } = useI18N();
    const palette = useConceptPalette();
    // 响应式列数：小屏 3 列；折叠内屏/阔直板/横屏 4 列；平板/大屏展开 5 列
    const breakpoint = useBreakpoint();
    const numColumns =
        breakpoint === 'expanded' ? 5 : breakpoint === 'medium' ? 4 : 3;
    const [images, setImages] = useState<
        import('@ft/core/artistImages').IArtistImage[]
    >([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        getArtistImages(String(musicItem?.artist ?? ''))
            .then(list => {
                if (alive) setImages(list);
            })
            .finally(() => {
                if (alive) setLoading(false);
            });
        return () => {
            alive = false;
        };
    }, [musicItem]);

    const pick = (url: string) => {
        writePosterDraft(songKeyOf(musicItem), { bgUrl: url });
        navigation.goBack();
    };

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{t('posterImage.title')}</AppBar>

            {loading ? (
                <View style={styles.empty}>
                    <ActivityIndicator color={palette.accent} />
                    <ThemeText style={styles.tip}>
                        {t('posterImage.loading')}
                    </ThemeText>
                </View>
            ) : images.length ? (
                <ScrollView contentContainerStyle={styles.grid}>
                    {images.map(image => (
                        <Pressable
                            hitSlop={8}
                            key={image.id}
                            onPress={() => pick(image.url)}
                            style={[
                                styles.cell,
                                { width: `${100 / numColumns}%` },
                            ]}
                        >
                            <FastImage
                                style={styles.thumb}
                                source={image.url}
                            />
                            <ThemeText
                                numberOfLines={1}
                                style={styles.cellText}
                            >
                                {image.title ??
                                    t(`posterImage.kind.${image.kind}`)}
                            </ThemeText>
                        </Pressable>
                    ))}
                </ScrollView>
            ) : (
                <View style={styles.empty}>
                    <ThemeText style={styles.tip}>
                        {t('posterImage.empty')}
                    </ThemeText>
                </View>
            )}
        </VerticalSafeAreaView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        grid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            paddingHorizontal: rpx(12),
            paddingBottom: rpx(48),
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        cell: { padding: rpx(8) },
        thumb: { width: '100%', aspectRatio: 1, borderRadius: rpx(12) },
        cellText: { marginTop: rpx(6), fontSize: rpx(18), opacity: 0.7 },
        empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
        tip: {
            marginTop: rpx(16),
            opacity: 0.7,
            paddingHorizontal: rpx(40),
            textAlign: 'center',
        },
    }),
);
