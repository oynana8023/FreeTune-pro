import { buildTabBarOptions } from "@ft/base/tabBarOptions";
import TabLabel from "@ft/components/tabLabel";
import useColors from "@ft/hooks/useColors";
import { useI18N } from "@ft/i18n";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import rpx from "@ft/utils/rpx";
import { useAtomValue } from "jotai";
import React, { useState } from "react";
import { StyleSheet } from "react-native";
import { SceneMap, TabBar, TabView } from "react-native-tab-view";

import { queryResultAtom } from "../store/atoms";

import content from "./content";
import ResultList from "./resultList";


const sceneMap = {
    album: BodyContentWrapper,
    music: BodyContentWrapper,
} as unknown as Record<string, React.FC>;

const routes = [
    {
        key: "music",
        i18nKey: "common.singleMusic",
        title: "单曲",
    },
    {
        key: "album",
        i18nKey: "common.album",
        title: "专辑",
    },
];

export default function Body() {
    const [index, setIndex] = useState(0);
    const colors = useColors();
    const { t } = useI18N();

    return (
        <TabView
            lazy
            style={style.wrapper}
            navigationState={{
                index,
                routes,
            }}
            renderTabBar={props => (
                <TabBar
                    {...props}
                    style={style.transparentColor}
                    tabStyle={style.autoTab}
                    renderIndicator={() => null}
                    pressColor="transparent"
                    inactiveColor={colors.text}
                    activeColor={colors.primary}
                    options={buildTabBarOptions(
                        routes,
                        (route, focused, color) => (
                            <TabLabel
                                focused={focused}
                                color={color}
                                text={t(route.i18nKey as any) ?? route.title}
                            />
                        ),
                    )}
                />
            )}
            renderScene={SceneMap(sceneMap)}
            onIndexChange={setIndex}
            initialLayout={{ width: rpx(750) }}
        />
    );
}

export function BodyContentWrapper(props: {
    route: { key: IArtist.ArtistMediaType };
}) {
    const tab: IArtist.ArtistMediaType = props.route.key;
    const queryResult = useAtomValue(queryResultAtom);

    const Component = content[tab];
    const data = queryResult[tab];
    if (!Component || !data) {
        return null;
    }
    const renderItem = ({
        item,
        index,
    }: {
        item: ICommon.SupportMediaItemBase[IArtist.ArtistMediaType];
        index: number;
    }) => (
        <Component item={item} index={index} />
    );

    return <ResultList tab={tab} data={data} renderItem={renderItem} />;
}

const style = StyleSheet.create({
    wrapper: {
        zIndex: 100,
        width: "100%",
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: "center",
    },
    autoTab: {
        width: "auto",
    },
    transparentColor: {
        backgroundColor: "transparent",
        shadowColor: "transparent",
        borderColor: "transparent",
    },
});
