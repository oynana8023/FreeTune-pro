import { buildTabBarOptions } from '@ft/base/tabBarOptions';
import TabLabel from '@ft/components/tabLabel';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import rpx from '@ft/utils/rpx';
import { useAtomValue } from 'jotai';
import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { SceneMap, TabBar, TabView } from 'react-native-tab-view';

import { queryResultAtom } from '../store/atoms';

import content from './content';
import PhotoContentWrapper from './photoContent';
import ResultList from './resultList';

const sceneMap = {
    album: BodyContentWrapper,
    music: BodyContentWrapper,
    photo: PhotoContentWrapper,
} as unknown as Record<string, React.FC>;

const routes = [
    {
        key: 'music',
        i18nKey: 'common.singleMusic',
        title: '单曲',
    },
    {
        key: 'album',
        i18nKey: 'common.album',
        title: '专辑',
    },
    {
        key: 'photo',
        i18nKey: 'common.photo',
        title: '写真',
    },
];

export default function Body() {
    const [index, setIndex] = useState(0);
    const palette = useConceptPalette();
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
                    inactiveColor={palette.textSecondary}
                    activeColor={palette.accent}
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

type WorkTab = 'music' | 'album';

export function BodyContentWrapper(props: { route: { key: WorkTab } }) {
    const tab: WorkTab = props.route.key;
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
        item: ICommon.SupportMediaItemBase[WorkTab];
        index: number;
    }) => <Component item={item} index={index} />;

    return <ResultList tab={tab} data={data} renderItem={renderItem} />;
}

const style = StyleSheet.create({
    wrapper: {
        zIndex: 100,
        width: '100%',
        maxWidth: MAX_CONTENT_WIDTH,
        alignSelf: 'center',
    },
    autoTab: {
        width: 'auto',
    },
    transparentColor: {
        backgroundColor: 'transparent',
        shadowColor: 'transparent',
        borderColor: 'transparent',
    },
});
