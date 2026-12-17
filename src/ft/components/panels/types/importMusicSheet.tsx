/**
 * 导入面板（分享链接 / 曲目 ID）
 *
 * 两段入口：
 *   1. 自动识别：把整段分享文本丢给所有具备导入能力的插件，先试单曲（`importMusicItem`），
 *      再试歌单（`importPlaylist` / 旧名 `importMusicSheet`），首个成功即停，用户不必先选平台。
 *   2. 指定平台：老用户的习惯路径，逐平台手动导，插件的 hints 可正常显示。
 *
 * 识别到单曲直接进歌曲操作面板（播放/收藏/下载都在里面），识别到歌单进「加入歌单」。
 */
import Icon from '@ft/base/icon';
import ListItem from '@ft/base/listItem';
import NoPlugin from '@ft/base/noPlugin';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import PanelBase from '@ft/components/panels/base/panelBase';
import PanelHeader from '@ft/components/panels/base/panelHeader';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import rpx, { vmax, responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import PluginManager from '@/compat/pluginManager';

import { showPanel } from '../usePanel';

import type { ILegacyPlugin } from '@/compat/pluginManager';

/** 识别结果：单曲或歌单，两者后续动作完全不同 */
type DetectedResult =
    | { kind: 'item'; item: IMusic.IMusicItem }
    | { kind: 'list'; list: IMusic.IMusicItem[] };

/** 单个插件上的导入方法，两套协议都认 */
function importMethodsOf(plugin: ILegacyPlugin) {
    const methods = plugin.methods as any;
    return {
        item: methods?.importMusicItem as
            | ((text: string) => Promise<IMusic.IMusicItem | null>)
            | undefined,
        list: (methods?.importPlaylist ?? methods?.importMusicSheet) as
            | ((text: string) => Promise<IMusic.IMusicItem[]>)
            | undefined,
        owner: methods,
    };
}

/**
 * 跨插件自动识别。
 *
 * 顺序：逐插件先单曲后歌单——单曲请求最轻，且歌单链接在单曲方法上通常返回 null。
 * 单插件抛错只吞掉自己这一次，不影响后续插件（插件质量差异极大，不能一个坏插件卡死整条链）。
 */
async function detectAcrossPlugins(
    text: string,
    plugins: ILegacyPlugin[],
): Promise<DetectedResult | null> {
    for (const plugin of plugins) {
        const { item, list, owner } = importMethodsOf(plugin);
        if (item) {
            try {
                const result = await item.call(owner, text);
                if (result?.id) {
                    return { kind: 'item', item: result };
                }
            } catch {
                // 这一插件不认这个链接，继续
            }
        }
        if (list) {
            try {
                const result = await list.call(owner, text);
                if (Array.isArray(result) && result.length) {
                    return { kind: 'list', list: result };
                }
            } catch {
                // 同上
            }
        }
    }
    return null;
}

export default function ImportMusicSheet() {
    const validPlugins =
        PluginManager.getSortedPluginsWithAbility('importMusicSheet');
    const { t } = useI18N();
    const palette = useConceptPalette();

    const safeAreaInsets = useSafeAreaInsets();

    /** 拿到识别结果后按类型分流，不在这里替用户决定「导入 = 加入歌单」 */
    const handleDetected = (result: DetectedResult) => {
        if (result.kind === 'item') {
            showPanel('MusicItemOptions', { musicItem: result.item });
            return;
        }
        showDialog('SimpleDialog', {
            title: t('panel.importMusicSheet.prepareImport'),
            content: t('panel.importMusicSheet.foundSongs', {
                count: result.list.length,
            }),
            onOk() {
                showPanel('AddToMusicSheet', { musicItem: result.list });
            },
        });
    };

    /** 指定平台的导入：只走这一插件，行为与旧版一致 */
    const importWithPlugin = (plugin: ILegacyPlugin) => {
        showPanel('SimpleInput', {
            title: t('panel.importMusicSheet.title'),
            placeholder: t('panel.importMusicSheet.placeholder'),
            hints: (plugin as any).instance?.hints?.importMusicSheet,
            maxLength: 1000,
            async onOk(text: string, closePanel: () => void) {
                // 空输入不关面板、不发给插件：插件对空串的行为各不一样（有的直接抛错、
                // 有的返回整个推荐歌单），先挡在本地最稳
                if (!text.trim()) {
                    Toast.warn(t('panel.importMusicSheet.emptyInput'));
                    return;
                }
                closePanel();
                const { item, list, owner } = importMethodsOf(plugin);
                try {
                    if (item) {
                        const single = await item.call(owner, text);
                        if (single?.id) {
                            showPanel('MusicItemOptions', {
                                musicItem: single,
                            });
                            return;
                        }
                    }
                    if (list) {
                        const songs = await list.call(owner, text);
                        if (Array.isArray(songs) && songs.length) {
                            handleDetected({ kind: 'list', list: songs });
                            return;
                        }
                    }
                } catch {
                    // 落到下面统一提示
                }
                Toast.warn(t('panel.importMusicSheet.invalidLink'));
            },
        });
    };

    const onAutoDetect = () => {
        showPanel('SimpleInput', {
            title: t('panel.importMusicSheet.autoTitle'),
            placeholder: t('panel.importMusicSheet.autoPlaceholder'),
            maxLength: 1000,
            async onOk(text: string, closePanel: () => void) {
                const text2 = text.trim();
                if (!text2) {
                    Toast.warn(t('panel.importMusicSheet.emptyInput'));
                    return;
                }
                closePanel();
                Toast.success(t('panel.importMusicSheet.importing'));
                const detected = await detectAcrossPlugins(text2, validPlugins);
                if (!detected) {
                    Toast.warn(t('panel.importMusicSheet.invalidLink'));
                    return;
                }
                handleDetected(detected);
            },
        });
    };

    return (
        <PanelBase
            height={vmax(60)}
            renderBody={() => (
                <>
                    <PanelHeader
                        hideButtons
                        title={t('panel.importMusicSheet.title')}
                    />
                    {validPlugins.length ? (
                        <View style={globalStyle.fwflex1}>
                            <ListItem
                                withHorizontalPadding
                                onPress={onAutoDetect}
                            >
                                <View
                                    style={[
                                        styles.autoIcon,
                                        { backgroundColor: palette.accentSoft },
                                    ]}
                                >
                                    <Icon
                                        name="link"
                                        size={rpx(30)}
                                        color={palette.accent}
                                    />
                                </View>
                                <ListItem.Content
                                    title={t(
                                        'panel.importMusicSheet.autoTitle',
                                    )}
                                    description={t(
                                        'panel.importMusicSheet.autoHint',
                                    )}
                                />
                            </ListItem>
                            <ThemeText
                                style={[
                                    styles.groupTitle,
                                    { color: palette.textTertiary },
                                ]}
                            >
                                {t('panel.importMusicSheet.pickPlatform')}
                            </ThemeText>
                            <FlatList
                                data={validPlugins}
                                keyExtractor={plugin => plugin.hash}
                                style={{
                                    marginBottom: safeAreaInsets.bottom,
                                }}
                                renderItem={({ item: plugin }) => (
                                    <ListItem
                                        withHorizontalPadding
                                        key={`${plugin.hash}`}
                                        onPress={() => importWithPlugin(plugin)}
                                    >
                                        <ListItem.Content
                                            title={plugin.platform}
                                        />
                                    </ListItem>
                                )}
                            />
                        </View>
                    ) : (
                        <NoPlugin
                            notSupportType={t('panel.importMusicSheet.title')}
                        />
                    )}
                </>
            )}
        />
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        autoIcon: {
            width: rpx(64),
            height: rpx(64),
            borderRadius: rpx(16),
            alignItems: 'center',
            justifyContent: 'center',
        },
        groupTitle: {
            fontSize: rpx(22),
            paddingHorizontal: rpx(32),
            paddingTop: rpx(16),
            paddingBottom: rpx(8),
        },
    }),
);
