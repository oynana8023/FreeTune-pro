import AppText from '@ft/base/appText';
import Image from '@ft/base/image';
import Tag from '@ft/base/tag';
import { useI18N } from '@ft/i18n';
import { useParams } from '@ft/router';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { useAtomValue } from 'jotai';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

import { scrollToTopAtom } from '../store/atoms';

const headerHeight = rpx(350);

interface IHeaderProps {
    neverFold?: boolean;
}

export default function Header(props: IHeaderProps) {
    const { neverFold } = props;

    const { artistItem } = useParams<'artist-detail'>();

    const heightValue = useSharedValue(headerHeight);
    const opacityValue = useSharedValue(1);
    const scrollToTopState = useAtomValue(scrollToTopAtom);

    const { t } = useI18N();
    const palette = useConceptPalette();

    const heightStyle = useAnimatedStyle(() => {
        return {
            height: heightValue.value,
            opacity: opacityValue.value,
        };
    });

    const avatar = artistItem.avatar?.startsWith('//')
        ? `https:${artistItem.avatar}`
        : artistItem.avatar;

    /** 元信息标签：地区，上游缺省就不渲染 */
    const metaTags: string[] = [];
    if (artistItem.region) {
        metaTags.push(artistItem.region);
    }

    /** 折叠 */
    useEffect(() => {
        if (neverFold) {
            heightValue.value = withTiming(headerHeight);
            opacityValue.value = withTiming(1);
            return;
        }
        if (scrollToTopState) {
            heightValue.value = withTiming(headerHeight);
            opacityValue.value = withTiming(1);
        } else {
            heightValue.value = withTiming(0);
            opacityValue.value = withTiming(0);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, [scrollToTopState, neverFold]);

    return (
        <Animated.View style={[styles.wrapper, heightStyle]}>
            <View style={styles.headerWrapper}>
                <Image
                    emptySrc={ImgAsset.albumDefault}
                    uri={avatar}
                    style={styles.artist}
                />
                <View style={styles.info}>
                    <View style={styles.title}>
                        <AppText
                            style={[
                                styles.titleText,
                                { color: palette.text, fontSize: rpx(32) },
                            ]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                        >
                            {artistItem?.name ?? ''}
                        </AppText>
                        {artistItem.platform ? (
                            <Tag tagName={artistItem.platform} />
                        ) : null}
                    </View>

                    {metaTags.length ? (
                        <View style={styles.metaRow}>
                            {metaTags.map(tag => (
                                <View
                                    key={tag}
                                    style={[
                                        styles.metaTag,
                                        {
                                            backgroundColor: palette.accentSoft,
                                        },
                                    ]}
                                >
                                    <AppText
                                        style={{
                                            color: palette.textSecondary,
                                            fontSize: rpx(20),
                                        }}
                                    >
                                        {tag}
                                    </AppText>
                                </View>
                            ))}
                        </View>
                    ) : null}

                    {artistItem.fans ? (
                        <AppText
                            style={{
                                color: palette.textSecondary,
                                fontSize: rpx(26),
                            }}
                        >
                            {t('artistDetail.fansCount', {
                                count: artistItem.fans,
                            })}
                        </AppText>
                    ) : null}
                </View>
            </View>

            <AppText
                style={[
                    styles.description,
                    { color: palette.textSecondary, fontSize: rpx(22) },
                ]}
                numberOfLines={2}
                ellipsizeMode="tail"
            >
                {artistItem?.description ?? ''}
            </AppText>
        </Animated.View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            // 原来写死 rpx(750)，折叠内屏/平板上右侧会空出来一条；改为跟随容器宽度
            width: '100%',
            height: headerHeight,
            zIndex: 1,
        },
        artist: {
            width: rpx(168),
            height: rpx(168),
            borderRadius: rpx(84),
        },
        headerWrapper: {
            width: '100%',
            paddingTop: rpx(24),
            paddingHorizontal: rpx(32),
            height: rpx(240),
            flexDirection: 'row',
            alignItems: 'center',
        },
        info: {
            flex: 1,
            marginLeft: rpx(28),
            justifyContent: 'space-around',
            height: rpx(150),
        },
        title: {
            flexDirection: 'row',
            alignItems: 'center',
        },
        titleText: {
            marginRight: rpx(18),
            maxWidth: rpx(420),
        },
        metaRow: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            marginTop: rpx(10),
        },
        metaTag: {
            height: rpx(36),
            paddingHorizontal: rpx(14),
            borderRadius: rpx(18),
            justifyContent: 'center',
            alignItems: 'center',
            marginRight: rpx(12),
            marginBottom: rpx(8),
        },
        description: {
            marginTop: rpx(16),
            width: '100%',
            paddingHorizontal: rpx(32),
        },
    }),
);
