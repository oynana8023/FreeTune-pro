import Text from '@ft/base/appText';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

interface IProps {
    title: string;
    /** 标题右侧的次要说明，比如「共 12 个」 */
    subtitle?: string;
    /** 右侧动作文案，传入才显示，例如「全部」 */
    actionText?: string;
    onAction?: () => void;
    /** 换一批/加载中：禁用按钮并置灰，避免连点重复打源 */
    loading?: boolean;
}

/**
 * 概念版的区块标题：左侧粗体标题 + 右侧轻量「全部 ›」。
 *
 * 上游各页面用的是 ThemeText + 下划线 Tab，和概念版的「大标题 + 留白」不是一套语言，
 * 因此单独抽一个。文字颜色全部走 conceptTokens，换肤时只需改 token。
 */
export default function SectionHeader(props: IProps) {
    const { title, subtitle, actionText, onAction, loading } = props;
    const palette = useConceptPalette();

    return (
        <View style={styles.wrapper}>
            <View style={styles.titleGroup}>
                <Text
                    accessibilityRole="header"
                    style={[styles.title, { color: palette.text }]}
                >
                    {title}
                </Text>
                {subtitle ? (
                    <Text
                        style={[
                            styles.subtitle,
                            { color: palette.textTertiary },
                        ]}
                    >
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            {actionText ? (
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={actionText}
                    accessibilityState={{ disabled: loading }}
                    disabled={loading}
                    hitSlop={rpx(16)}
                    onPress={onAction}
                    style={({ pressed }) => [
                        styles.action,
                        { opacity: loading ? 0.4 : pressed ? 0.6 : 1 },
                    ]}
                >
                    <Text
                        style={[
                            styles.actionText,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {actionText}
                    </Text>
                </Pressable>
            ) : null}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: rpx(18),
        },
        titleGroup: {
            flexDirection: 'row',
            alignItems: 'baseline',
            flexShrink: 1,
        },
        title: {
            fontSize: rpx(34),
            fontWeight: '700',
            letterSpacing: rpx(0.5),
        },
        subtitle: {
            fontSize: rpx(22),
            marginLeft: rpx(12),
        },
        action: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingLeft: rpx(16),
        },
        actionText: {
            fontSize: rpx(24),
        },
    }),
);
