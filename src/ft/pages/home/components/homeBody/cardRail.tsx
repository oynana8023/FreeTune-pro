import Text from '@ft/base/appText';
import FastImage from '@ft/base/fastImage';
import Icon from '@ft/base/icon';
import { useI18N } from '@ft/i18n';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { isSameMediaItem } from '@ft/utils/mediaUtils';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useCurrentMusic } from '@/compat/trackPlayer';

/**
 * 首页横向卡片流（概念版的核心版式）
 *
 * 上游首页是「四宫格 + 竖向长列表」，没有横向滚动区；
 * 概念版首页大量使用「一行大图卡 + 横向滑动」，视觉上更像内容产品。
 *
 * 尺寸说明：卡片宽度在渲染时实时调用 rpx()，不写成模块级常量，
 * 否则折叠屏展开 / 旋转后卡片宽度不会跟随（之前 rpx 改造踩过这个坑）。
 */

/** 卡片容器：统一横向内边距与卡片间距 */
export function CardRail(props: { children: React.ReactNode }) {
    const { children } = props;

    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.railContent}
        >
            {children}
        </ScrollView>
    );
}

interface IMusicCardProps {
    musicItem: IMusic.IMusicItem;
    onPress?: () => void;
}

/** 歌曲卡：1:1 封面 + 标题 + 歌手，播放中的卡片加高亮描边与角标 */
export function MusicCard(props: IMusicCardProps) {
    const { t } = useI18N();
    const { musicItem, onPress } = props;
    const palette = useConceptPalette();
    const currentMusic = useCurrentMusic();
    const isCurrent =
        !!currentMusic && isSameMediaItem(currentMusic, musicItem);
    const size = rpx(220);

    return (
        <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`${musicItem.title}${
                musicItem.artist ? `，${musicItem.artist}` : ''
            }`}
            onPress={onPress}
            style={({ pressed }) => [
                styles.card,
                { width: size, opacity: pressed ? 0.8 : 1 },
            ]}
        >
            <View
                style={[
                    styles.cover,
                    {
                        width: size,
                        height: size,
                        backgroundColor: palette.surfaceMuted,
                    },
                    isCurrent
                        ? [styles.coverActive, { borderColor: palette.accent }]
                        : null,
                ]}
            >
                <FastImage
                    style={styles.coverImage}
                    source={musicItem.artwork}
                    placeholderSource={ImgAsset.albumDefault}
                />
                <View
                    style={[
                        styles.playBadge,
                        { backgroundColor: palette.surfaceGlass },
                    ]}
                >
                    <Icon
                        name={isCurrent ? 'motion-play' : 'play'}
                        size={rpx(24)}
                        color={isCurrent ? palette.accent : palette.text}
                    />
                </View>
            </View>
            <Text
                numberOfLines={1}
                style={[
                    styles.cardTitle,
                    {
                        color: isCurrent ? palette.accent : palette.text,
                    },
                ]}
            >
                {musicItem.title}
            </Text>
            <Text
                numberOfLines={1}
                style={[styles.cardSub, { color: palette.textTertiary }]}
            >
                {musicItem.artist ?? t('common.unknownArtist')}
            </Text>
        </Pressable>
    );
}

interface ISheetCardProps {
    title: string;
    cover?: string;
    /** 封面右下角的数量角标，例如「12 首」 */
    countText?: string;
    /** 标题下的副标，例如歌手名 */
    sub?: string;
    onPress?: () => void;
}

/** 歌单卡：1:1 封面 + 数量角标 + 标题（可选歌手副标） */
export function SheetCard(props: ISheetCardProps) {
    const { title, cover, countText, sub, onPress } = props;
    const palette = useConceptPalette();
    const size = rpx(220);

    return (
        <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={onPress}
            style={({ pressed }) => [
                styles.card,
                { width: size, opacity: pressed ? 0.8 : 1 },
            ]}
        >
            <View
                style={[
                    styles.cover,
                    {
                        width: size,
                        height: size,
                        backgroundColor: palette.surfaceMuted,
                    },
                ]}
            >
                <FastImage
                    style={styles.coverImage}
                    source={cover}
                    placeholderSource={ImgAsset.albumDefault}
                />
                {countText ? (
                    <View
                        style={[
                            styles.countBadge,
                            { backgroundColor: palette.badgeBg },
                        ]}
                    >
                        <Icon
                            name="musical-note"
                            size={rpx(20)}
                            color={palette.badgeText}
                        />
                        <Text
                            style={[
                                styles.countText,
                                { color: palette.badgeText },
                            ]}
                        >
                            {countText}
                        </Text>
                    </View>
                ) : null}
            </View>
            <Text
                numberOfLines={1}
                style={[styles.cardTitle, { color: palette.text }]}
            >
                {title}
            </Text>
            {sub ? (
                <Text
                    numberOfLines={1}
                    style={[styles.cardSub, { color: palette.textTertiary }]}
                >
                    {sub}
                </Text>
            ) : null}
        </Pressable>
    );
}

interface IActionCardProps {
    icon: React.ComponentProps<typeof Icon>['name'];
    title: string;
    subtitle?: string;
    onPress?: () => void;
}

/**
 * 动作卡：卡片流末尾的「新建 / 导入」。
 * 用虚线边框 + 浅底，与内容卡区分，避免用户误以为是歌单。
 */
export function ActionCard(props: IActionCardProps) {
    const { icon, title, subtitle, onPress } = props;
    const palette = useConceptPalette();
    const size = rpx(220);

    return (
        <Pressable
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={title}
            onPress={onPress}
            style={({ pressed }) => [
                styles.card,
                { width: size, opacity: pressed ? 0.7 : 1 },
            ]}
        >
            <View
                style={[
                    styles.actionBox,
                    {
                        width: size,
                        height: size,
                        backgroundColor: palette.accentSoft,
                        borderColor: palette.divider,
                    },
                ]}
            >
                <Icon name={icon} size={rpx(48)} color={palette.accent} />
                <Text style={[styles.actionTitle, { color: palette.accent }]}>
                    {title}
                </Text>
            </View>
            <Text
                numberOfLines={1}
                style={[styles.cardSub, { color: palette.textTertiary }]}
            >
                {subtitle ?? ' '}
            </Text>
        </Pressable>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        railContent: {
            paddingHorizontal: rpx(32),
            paddingBottom: rpx(4),
        },
        card: {
            marginRight: rpx(20),
        },
        cover: {
            borderRadius: rpx(26),
            overflow: 'hidden',
        },
        coverActive: {
            borderWidth: rpx(3),
        },
        coverImage: {
            width: '100%',
            height: '100%',
        },
        playBadge: {
            position: 'absolute',
            right: rpx(12),
            bottom: rpx(12),
            width: rpx(48),
            height: rpx(48),
            borderRadius: rpx(24),
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
        },
        countBadge: {
            position: 'absolute',
            right: rpx(10),
            bottom: rpx(10),
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: rpx(10),
            paddingVertical: rpx(4),
            borderRadius: rpx(12),
        },
        countText: {
            fontSize: rpx(20),
            marginLeft: rpx(4),
        },
        cardTitle: {
            fontSize: rpx(26),
            fontWeight: '600',
            marginTop: rpx(14),
        },
        cardSub: {
            fontSize: rpx(22),
            marginTop: rpx(6),
        },
        actionBox: {
            borderRadius: rpx(26),
            borderWidth: StyleSheet.hairlineWidth,
            alignItems: 'center',
            justifyContent: 'center',
        },
        actionTitle: {
            fontSize: rpx(24),
            fontWeight: '600',
            marginTop: rpx(12),
        },
    }),
);
