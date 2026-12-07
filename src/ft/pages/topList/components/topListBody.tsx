import CollapsibleSourceTab from "@ft/base/collapsibleSourceTab";
import NoPlugin from "@ft/base/noPlugin";
import i18n from "@ft/i18n";
import rpx from "@ft/utils/rpx";
import React, { useCallback, useState } from "react";
import { TabView } from "react-native-tab-view";

import PluginManager from "@/compat/pluginManager";


import BoardPanelWrapper from "./boardPanelWrapper";


interface IProps {
    expanded?: boolean;
    onExpandedChange?: (v: boolean) => void;
}

export default function TopListBody({ expanded, onExpandedChange }: IProps) {
    const routes = PluginManager.getSortedPluginsWithAbility("getTopLists").map(_ => ({
        key: _.hash,
        title: _.name,
    }));
    const [index, setIndex] = useState(0);

    const renderScene = useCallback(
        (props: { route: { key: string } }) => (
            <BoardPanelWrapper hash={props?.route?.key} />
        ),
        [],
    );
    if (!routes?.length) {
        return <NoPlugin notSupportType={i18n.t("topList.title")} />;
    }

    return (
        <TabView
            lazy
            navigationState={{
                index,
                routes,
            }}
            renderTabBar={props => (
                <CollapsibleSourceTab
                    routes={props.navigationState.routes}
                    index={props.navigationState.index}
                    jumpTo={props.jumpTo}
                    expanded={expanded}
                    onExpandedChange={onExpandedChange}
                />
            )}
            renderScene={renderScene}
            onIndexChange={setIndex}
            initialLayout={{ width: rpx(750) }}
        />
    );
}
