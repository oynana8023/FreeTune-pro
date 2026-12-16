/**
 * 「去安装插件」主按钮
 *
 * 无插件空态不止一句「去侧边栏找插件管理」——用户懒得找，所以直接给一个
 * 杏橙胶囊按钮，一步跳到插件管理页（设置 → 插件管理）。
 */
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx from '@ft/utils/rpx';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

export default function InstallPluginCta() {
    const { t } = useI18N();
    const navigate = useNavigate();
    const palette = useConceptPalette();

    return (
        <Pressable hitSlop={8}
            onPress={() => {
                navigate(ROUTE_PATH.SETTING, { type: 'plugin' });
            }}
            style={({ pressed }) => [
                styles.btn,
                {
                    backgroundColor: palette.accent,
                    opacity: pressed ? 0.85 : 1,
                },
            ]}>
            <Text style={[styles.text, { color: palette.onAccent }]}>
                {t('noPlugin.installNow')}
            </Text>
        </Pressable>
    );
}

const styles = StyleSheet.create({
    btn: {
        minWidth: rpx(300),
        height: rpx(84),
        paddingHorizontal: rpx(48),
        borderRadius: rpx(42),
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: rpx(36),
    },
    text: {
        fontSize: rpx(28),
        fontWeight: '700',
    },
});
