import NoPlugin from '@ft/base/noPlugin';
import Button from '@ft/base/textButton';
import PanelBase from '@ft/components/panels/base/panelBase';
import TabLabel from '@ft/components/tabLabel';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { APP_FONT_FAMILY } from '@ft/tokens/font';
import globalStyle from '@ft/tokens/globalStyle';
import { fontSizeConst } from '@ft/tokens/uiConst';
import rpx, { vmax, vw, responsiveStyles } from '@ft/utils/rpx';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { TextInput } from 'react-native-gesture-handler';
import { SceneMap, TabBar, TabView } from 'react-native-tab-view';

import PluginManager from '@/compat/pluginManager';

import LyricList from './LyricList';
import useSearchLrc from './useSearchLrc';

interface INewMusicSheetProps {
    musicItem?: IMusic.IMusicItem | null;
}

export default function SearchLrc(props: INewMusicSheetProps) {
    const { musicItem } = props;
    const [input, setInput] = useState(
        musicItem?.alias ?? musicItem?.title ?? '',
    );
    const palette = useConceptPalette();
    const { t } = useI18N();

    const searchLrc = useSearchLrc();

    useEffect(() => {
        if (musicItem) {
            searchLrc(musicItem.alias || musicItem.title, 1);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    return (
        <PanelBase
            landscapeSize="wide"
            keyboardAvoidBehavior="none"
            height={vmax(80)}
            positionMethod="top"
            renderBody={() => (
                <View style={style.wrapper}>
                    <View style={style.titleContainer}>
                        <TextInput
                            value={input}
                            onChangeText={_ => {
                                setInput(_);
                            }}
                            onSubmitEditing={() => {
                                searchLrc(input, 1);
                            }}
                            style={[
                                style.input,
                                {
                                    color: palette.text,
                                    backgroundColor: palette.surfaceMuted,
                                    fontFamily: APP_FONT_FAMILY,
                                },
                            ]}
                            placeholderTextColor={palette.textTertiary}
                            placeholder={t('panel.searchLrc.inputPlaceholder')}
                            maxLength={80}
                        />
                        <Button
                            style={style.searchBtn}
                            onPress={() => {
                                searchLrc(input, 1);
                            }}
                        >
                            {t('common.search')}
                        </Button>
                    </View>
                    <LyricResultBodyWrapper />
                </View>
            )}
        />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        /** 透明底 Tab 栏：阴影/描边都去掉，避免压在歌词面板上出现硬边 */
        transparentBar: {
            backgroundColor: 'transparent',
            shadowColor: 'transparent',
            borderColor: 'transparent',
        },
        /** Tab 自身宽度交给内容决定 */
        autoTab: {
            width: 'auto',
        },
        /** 选中指示条：高度是设计常量 */
        indicator: {
            height: rpx(4),
        },
        wrapper: {
            width: rpx(750),
            paddingTop: rpx(36),
            flex: 1,
        },
        titleContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            marginBottom: rpx(6),
            paddingHorizontal: rpx(24),
        },

        opeartions: {
            width: rpx(750),
            paddingHorizontal: rpx(24),
            flexDirection: 'row',
            height: rpx(100),
            alignItems: 'center',
            justifyContent: 'space-between',
        },
        input: {
            borderRadius: rpx(12),
            fontSize: fontSizeConst.content,
            lineHeight: fontSizeConst.content * 1.5,
            padding: rpx(12),
            flex: 1,
        },
        searchBtn: {
            marginLeft: rpx(12),
        },
    }),
);

function LyricResultBodyWrapper() {
    const [index, setIndex] = useState(0);
    const { t } = useI18N();

    const routes = useMemo<{ key: string; title: string }[]>(
        () =>
            PluginManager.getSortedSearchablePlugins('lyric').map(_ => ({
                key: _.hash,
                // 上游不再有 name 字段，用 platform 作为插件显示名
                title: _.platform,
            })),
        [],
    );

    const sceneMap = useMemo(() => {
        const scene: Record<string, any> = {};
        routes.forEach(r => {
            scene[r.key] = LyricList;
        });
        return SceneMap(scene);
    }, [routes]);

    const palette = useConceptPalette();
    // 指示条高度是设计常量，只有颜色随主题变
    const indicatorStyle = useMemo(
        () => ({ backgroundColor: palette.accent }),
        [palette.accent],
    );
    return routes?.length ? (
        <TabView
            style={globalStyle.fwflex1}
            lazy
            navigationState={{
                index,
                routes,
            }}
            renderTabBar={_ => (
                <TabBar
                    {..._}
                    scrollEnabled
                    style={style.transparentBar}
                    tabStyle={style.autoTab}
                    pressColor="transparent"
                    inactiveColor={palette.text}
                    activeColor={palette.accent}
                    // react-native-tab-view v4 起把 renderLabel 收进 options[routeKey].label
                    options={Object.fromEntries(
                        routes.map(r => [
                            r.key,
                            {
                                label: ({
                                    focused,
                                    color,
                                }: {
                                    focused: boolean;
                                    color: string;
                                }) => (
                                    <TabLabel
                                        focused={focused}
                                        color={color}
                                        text={
                                            r.title ??
                                            t('panel.searchLrc.unnamed')
                                        }
                                    />
                                ),
                            },
                        ]),
                    )}
                    indicatorStyle={[style.indicator, indicatorStyle]}
                />
            )}
            renderScene={sceneMap}
            onIndexChange={setIndex}
            initialLayout={{ width: vw(100) }}
        />
    ) : (
        <NoPlugin notSupportType={t('panel.searchLrc.notSupported')} />
    );
}
