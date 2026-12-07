import CollapsibleSourceTab from "@ft/base/collapsibleSourceTab";
import Empty from "@ft/base/empty";
import { searchResultsAtom } from "@ft/pages/searchPage/store/atoms";
import { RequestStateCode } from "@ft/tokens/commonConst";
import { vw } from "@ft/utils/rpx";
import { useAtomValue } from "jotai";
import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import { SceneMap, TabView } from "react-native-tab-view";

import PluginManager from "@/compat/pluginManager";


import { renderMap } from "./results";
import DefaultResults from "./results/defaultResults";
import ResultWrapper from "./resultWrapper";

import type { ISearchResult } from "@ft/pages/searchPage/store/atoms";

interface IResultSubPanelProps {
    tab: ICommon.SupportMediaType;
}

// 展示结果的视图
function getResultComponent(
    tab: ICommon.SupportMediaType,
    pluginHash: string,
    pluginName: string,
) {
    return tab in renderMap
        ? memo(
            () => {
                const searchResults = useAtomValue(searchResultsAtom);
                // 各类型结果形状按 ISearchResult<T> 分型，这里统一收宽到联合类型交给 ResultWrapper
                // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
                const pluginSearchResult = (searchResults[tab][pluginHash] ?? {
                    state: RequestStateCode.IDLE,
                    data: [],
                }) as ISearchResult<ICommon.SupportMediaType>;
                const pluginSearchResultRef =
                    useRef<ISearchResult<ICommon.SupportMediaType>>(
                        pluginSearchResult,
                    );

                useEffect(() => {
                    pluginSearchResultRef.current = pluginSearchResult;
                }, [pluginSearchResult]);

                return (
                    <ResultWrapper
                        tab={tab}
                        searchResult={pluginSearchResult}
                        pluginHash={pluginHash}
                        pluginName={pluginName}
                        pluginSearchResultRef={pluginSearchResultRef}
                    />
                );
            },
            () => true,
        )
        : () => <DefaultResults />;
}

/** 结果scene */
function getSubRouterScene(
    tab: ICommon.SupportMediaType,
    routes: Array<{ key: string; title: string }>,
) {
    const scene: Record<string, React.FC> = {};
    routes.forEach(r => {
        // todo: 是否声明不可搜索
        scene[r.key] = getResultComponent(tab, r.key, r.title);
    });
    return SceneMap(scene);
}

function ResultSubPanel(props: IResultSubPanelProps) {
    const [index, setIndex] = useState(0);

    const routes = PluginManager.getSortedSearchablePlugins(props.tab).map(
        _ => ({
            key: _.hash,
            title: _.name,
        }),
    );
    const renderScene = useMemo(
        () => getSubRouterScene(props.tab, routes),
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
        [props.tab],
    );

    if (!routes.length) {
        return <Empty />;
    }

    return (
        <TabView
            lazy
            navigationState={{
                index,
                routes,
            }}
            renderTabBar={tabProps => (
                <CollapsibleSourceTab
                    routes={tabProps.navigationState.routes}
                    index={tabProps.navigationState.index}
                    jumpTo={tabProps.jumpTo}
                />
            )}
            renderScene={renderScene}
            onIndexChange={setIndex}
            initialLayout={{ width: vw(100) }}
        />
    );
}

// 不然会一直重新渲染
export default memo(ResultSubPanel);
