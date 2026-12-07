/**
 * 搜索结果面板 一级页
 */
import { buildTabBarOptions } from "@ft/base/tabBarOptions";
import TabLabel from "@ft/components/tabLabel";
import useColors from "@ft/hooks/useColors";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import rpx, { vw } from "@ft/utils/rpx";
import React, { memo, useMemo, useState } from "react";
import { StyleSheet } from "react-native";
import { SceneMap, TabBar, TabView } from "react-native-tab-view";

import results from "./results";
import ResultSubPanel from "./resultSubPanel";


const routes = results;

const getRouterScene = (
    scenes: Array<{ key: ICommon.SupportMediaType }>,
) => {
    const scene: Record<string, () => JSX.Element> = {};
    scenes.forEach(r => {
        scene[r.key] = () => <ResultSubPanel tab={r.key} />;
    });
    return SceneMap(scene);
};

const renderScene = getRouterScene(routes);

function ResultPanel() {
    const params = useParams<"search-page">();
    // 外部指定类型（如点歌手/专辑名跳转）时，初始定位到对应标签
    const targetType = params?.type;
    const initialIndex = Math.max(
        0,
        routes.findIndex(r => r.key === targetType),
    );
    const [index, setIndex] = useState(initialIndex);
    const colors = useColors();
    const { t } = useI18N();
    // Tab 栏底色随主题变化，其余（透明阴影/边框、auto 宽度）是静态排版
    const tabBarBg = useMemo(() => ({ backgroundColor: colors.tabBar }), [colors.tabBar]);
    // 指示条高度是设计常量，只有颜色随主题变
    const indicatorStyle = useMemo(
        () => ({ backgroundColor: colors.primary }),
        [colors.primary],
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
                    inactiveColor={colors.text}
                    activeColor={colors.primary}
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
        shadowColor: "transparent",
        borderColor: "transparent",
    },
    autoTab: {
        width: "auto",
    },
    indicator: {
        height: rpx(4),
    },
});
