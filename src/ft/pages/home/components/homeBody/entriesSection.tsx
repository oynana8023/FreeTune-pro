import AppText from '@ft/base/appText';
import Icon from '@ft/base/icon';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

export interface HomeEntry {
    key: string;
    title: string;
    icon: React.ComponentProps<typeof Icon>['name'];
    route: (typeof ROUTE_PATH)[keyof typeof ROUTE_PATH];
    visible?: boolean;
}

/**
 * 发现页四入口导航卡
 *
 * 免费听 / 排行榜 / 歌手 / MV 四张入口，点击进对应二级列表页；首页不再铺各板块内容。
 */
export default function EntriesSection({ entries }: { entries: HomeEntry[] }) {
    const palette = useConceptPalette();
    const navigate = useNavigate();

    if (!entries.length) return null;

    return (
        <View style={styles.wrap}>
            <View style={styles.grid}>
                {entries.map(entry => (
                    <Pressable
                        key={entry.key}
                        accessibilityRole="button"
                        accessibilityLabel={entry.title}
                        hitSlop={8}
                        onPress={() => navigate(entry.route)}
                        style={({ pressed }) => [
                            styles.card,
                            {
                                backgroundColor: palette.surfaceMuted,
                                opacity: pressed ? 0.75 : 1,
                            },
                        ]}
                    >
                        <View
                            style={[
                                styles.iconWrap,
                                { backgroundColor: palette.accentSoft },
                            ]}
                        >
                            <Icon
                                name={entry.icon}
                                size={rpx(40)}
                                color={palette.accentDeep}
                            />
                        </View>
                        <AppText
                            numberOfLines={1}
                            style={[styles.title, { color: palette.text }]}
                        >
                            {entry.title}
                        </AppText>
                    </Pressable>
                ))}
            </View>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        wrap: {
            marginTop: rpx(24),
        },
        grid: {
            flexDirection: 'row',
            gap: rpx(24),
            paddingHorizontal: rpx(32),
        },
        card: {
            flex: 1,
            alignItems: 'center',
            paddingVertical: rpx(28),
            paddingHorizontal: rpx(8),
            borderRadius: rpx(20),
            gap: rpx(16),
        },
        iconWrap: {
            width: rpx(88),
            height: rpx(88),
            borderRadius: rpx(24),
            alignItems: 'center',
            justifyContent: 'center',
        },
        title: {
            fontSize: rpx(24),
            fontWeight: '600',
        },
    }),
);
