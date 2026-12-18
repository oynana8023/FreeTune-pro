/**
 * 搜索结果面板 一级页
 */
import { buildTabBarOptions } from '@ft/base/tabBarOptions';
import TabLabel from '@ft/components/tabLabel';
import { useI18N } from '@ft/i18n';
import { useParams } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { vw } from '@ft/utils/rpx';
import React, { memo, useMemo, useState } from 'react';
import { StyleSheet } from 'react-native';
import { SceneMap, TabBar, TabView } from 'react-native-tab-view';

import results from './results';
import ResultSubPanel from './resultSubPanel';

const routes = results;

const getRouterScene = (scenes: Array<{ key: ICommon.SupportMediaType }>) => {
    const scene: Record<string, () => JSX.Element> = {};
    scenes.forEach(r => {
        scene[r.key] = () => <ResultSubPanel tab={r.key} />;
    });
    return SceneMap(scene);
};

const renderScene = getRouterScene(routes);

function ResultPanel() {
    const params = useParams<'search-page'>();
    // 外部指定类型（如点歌手/专辑名跳转）时，初始定位到对应标签
    const targetType = params?.type;
    const initialIndex = Math.max(
        0,
        routes.findIndex(r => r.key === targetType),
    );
    const [index, setIndex] = useState(initialIndex);
    const palette = useConceptPalette();
    const { t } = useI18N();
    /*
     * Tab 栏不再铺一块不透明底色：这一页背后是暖阳渐变，纯白/奶白块会切出一条横带。
     * 改成透明 + 底部发丝分割线，层级靠「线」而不是「块」表达。
     */
    const tabBarBg = useMemo(
        () => ({
            backgroundColor: 'transparent',
            borderBottomColor: palette.divider,
            borderBottomWidth: StyleSheet.hairlineWidth,
        }),
        [palette.divider],
    );
    // 指示条高度是设计常量，只有颜色随主题变
    const indicatorStyle = useMemo(
        () => ({ backgroundColor: palette.accent }),
        [palette.accent],
    );

    return (
        <TabView
            lazy
            navigationState={{
                index,
                routes,
            }}
            renderTabBar={props => (
                <TabBar
                    {...props}
                    scrollEnabled
                    style={[style.transparentBar, tabBarBg]}
                    // 未选中用次级文字色：全强度正文色会让「未选中」看起来也是重点
                    inactiveColor={palette.textSecondary}
                    activeColor={palette.accent}
                    tabStyle={style.autoTab}
                    options={buildTabBarOptions(
                        routes,
                        (route, focused, color) => (
                            <TabLabel
                                focused={focused}
                                color={color}
                                text={
                                    route.i18nKey
                                        ? t(route.i18nKey as any)
                                        : route.key
                                }
                            />
                        ),
                    )}
                    indicatorStyle={[style.indicator, indicatorStyle]}
                />
            )}
            renderScene={renderScene}
            onIndexChange={setIndex}
            initialLayout={{ width: vw(100) }}
        />
    );
}

export default memo(ResultPanel);

const style = StyleSheet.create({
    transparentBar: {
        shadowColor: 'transparent',
        shadowOpacity: 0,
        elevation: 0,
        borderColor: 'transparent',
    },
    autoTab: {
        width: 'auto',
    },
    indicator: {
        // 短横线而不是整条粗线：4rpx 高 + 圆角，和标签基线贴合
        height: rpx(4),
        borderRadius: rpx(2),
        bottom: rpx(2),
    },
});
