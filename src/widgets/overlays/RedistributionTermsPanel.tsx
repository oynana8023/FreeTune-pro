import { Linking, ScrollView, StyleSheet, View } from 'react-native';

import { definePanel, showToast } from '@/components/overlay';
import { IconButton, iconButtonEdgeInset } from '@/components/ui/IconButton';
import { Markdown } from '@/components/ui/Markdown';
import { Text } from '@/components/ui/Text';
import { layout, space } from '@/design';
import { useOrientation } from '@/hooks/useOrientation';
import { useT } from '@/i18n';
import { officialLinks } from '@/utils/officialLinks';

import type { OverlayProps } from '@/components/overlay';

/**
 * 本项目的二次开发约定：四条，与 LICENSE 里的 AGPL 全文互补
 * 正文由本仓库自行维护，不再引用任何第三方站点
 */
const REDISTRIBUTION_TERMS = `本软件完全免费，并基于 **AGPL-3.0 协议** 开源。如需使用本仓库代码进行二次开发，请遵守如下约定：

1. 二次分发版必须同样遵循 AGPL-3.0 协议，开源且免费
2. 合法合规使用代码，不得用于商业用途；修改后的软件造成的任何问题由修改者自行承担
3. 打包、二次分发时请保留开源协议与版权声明，并注明代码出处
4. 如开源协议或本约定发生变更，将在代码仓库内更新，不另行通知

代码已开源到 [Gitee](${officialLinks.repository})。`;

/**
 * 「二次开发约定」面板：本仓库对二次开发者提出的四条中文约定
 * 它与 LICENSE 里的 AGPL 全文不可互相替代——那是英文法律文本，这是中文的具体约定
 */
function RedistributionTermsPanelView({ close }: OverlayProps<void, void>) {
    const t = useT();
    const landscape = useOrientation() === 'landscape';

    const openLink = (url: string) => {
        Linking.openURL(url).catch(() => {
            showToast(t('feedback.openLinkFailed'), { type: 'error' });
        });
    };

    return (
        <View style={landscape ? styles.fill : undefined}>
            <View style={styles.header}>
                <Text
                    size="lg"
                    weight="bold"
                    numberOfLines={1}
                    accessibilityRole="header"
                    style={styles.title}
                >
                    {t('redistributionTermsPanel.title')}
                </Text>
                <IconButton
                    icon="x"
                    tone="textSecondary"
                    onPress={() => close()}
                    accessibilityLabel={t('common.close')}
                />
            </View>
            <ScrollView
                style={landscape ? styles.fill : styles.scrollShrink}
                contentContainerStyle={styles.body}
            >
                <Markdown
                    source={REDISTRIBUTION_TERMS}
                    onOpenLink={openLink}
                    linkAccessibilityHint={t(
                        'redistributionTermsPanel.a11y.linkHint',
                    )}
                />
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    fill: {
        flex: 1,
    },
    /**
     * 高度归 Panel 壳管（它已限到窗口八成并含底部安全区）
     * 这里只声明「空间不够时我可以被压缩」——Yoga 的 flexShrink 默认是 0，
     * 不声明就会溢出被壳裁掉，底部内容既看不见也滚不到
     */
    scrollShrink: {
        flexShrink: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: layout.screenGutter,
        /** 右端是贴边关闭按钮，外推后图标本体落回内容线 */
        paddingRight: iconButtonEdgeInset(layout.screenGutter),
        marginBottom: space.sm,
    },
    title: {
        flex: 1,
        marginRight: space.sm,
    },
    body: {
        paddingHorizontal: layout.screenGutter,
        paddingBottom: space.xl,
    },
});

/** 「二次开发约定」面板：开源与条款区的去处 */
export const showRedistributionTermsPanel = definePanel(
    RedistributionTermsPanelView,
);
