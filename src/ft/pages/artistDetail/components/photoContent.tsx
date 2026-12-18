/**
 * 歌手详情 - 写真 Tab
 *
 * 复用 core/artistImages 的跨插件回退：按歌手名反查能出写真的音源，
 * 照片优先、专辑封面次之、头像兜底。两列竖图网格；空态 / 失败重试复用 ListEmpty。
 * 写真本身不做分页（聚合层只取首屏多源），无「换一批」。
 */
import FastImage from '@ft/base/fastImage';
import ListEmpty from '@ft/base/listEmpty';
import { showPanel } from '@ft/components/panels/usePanel';
import { getArtistImages, type IArtistImage } from '@ft/core/artistImages';
import { useParams } from '@ft/router';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { FlashList } from '@shopify/flash-list';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

export default function PhotoContentWrapper() {
    const { artistItem } = useParams<'artist-detail'>();
    const palette = useConceptPalette();
    const [images, setImages] = useState<IArtistImage[]>([]);
    const [state, setState] = useState<RequestStateCode>(RequestStateCode.IDLE);

    const load = useCallback(async () => {
        setState(RequestStateCode.PENDING_FIRST_PAGE);
        try {
            const data = await getArtistImages(artistItem.name);
            setImages(data);
            setState(RequestStateCode.FINISHED);
        } catch {
            setState(RequestStateCode.ERROR);
        }
    }, [artistItem.name]);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <FlashList
            numColumns={2}
            data={images}
            keyExtractor={item => item.id}
            ListEmptyComponent={<ListEmpty state={state} onRetry={load} />}
            renderItem={({ item, index }) => (
                <View
                    style={[
                        styles.cell,
                        index % 2 === 0 ? styles.cellLeft : styles.cellRight,
                    ]}
                >
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={item.title ?? item.url}
                        hitSlop={8}
                        onPress={() =>
                            showPanel('ImageViewer', { url: item.url })
                        }
                    >
                        <View
                            style={[
                                styles.coverWrap,
                                { backgroundColor: palette.surfaceMuted },
                            ]}
                        >
                            <FastImage
                                style={styles.cover}
                                source={item.url}
                                placeholderSource={ImgAsset.albumDefault}
                            />
                        </View>
                    </Pressable>
                </View>
            )}
        />
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        cell: {
            width: '50%',
            marginBottom: rpx(20),
        },
        cellLeft: {
            paddingRight: rpx(12),
            paddingLeft: rpx(32),
        },
        cellRight: {
            paddingRight: rpx(32),
            paddingLeft: rpx(12),
        },
        coverWrap: {
            borderRadius: rpx(16),
            overflow: 'hidden',
        },
        cover: {
            width: '100%',
            aspectRatio: '3 / 4',
            borderRadius: rpx(16),
        },
    }),
);
