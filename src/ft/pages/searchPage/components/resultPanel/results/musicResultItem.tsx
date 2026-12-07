import MusicItem from "@ft/components/mediaItem/musicItem";
import { ISearchResult } from "@ft/pages/searchPage/store/atoms";
import React from "react";

import Config from "@/compat/appConfig";
import TrackPlayer from "@/compat/trackPlayer";

interface IMusicResultsProps {
    item: IMusic.IMusicItem;
    index: number;
    pluginSearchResultRef: React.MutableRefObject<ISearchResult<"music">>;
}

export default function MusicResultItem(props: IMusicResultsProps) {
    const { item: musicItem, pluginSearchResultRef } = props;

    return (
        <MusicItem
            musicItem={musicItem}
            onItemPress={() => {
                const clickBehavior = Config.getConfig(
                    "basic.clickMusicInSearch",
                );
                if (clickBehavior === "playMusicAndReplace") {
                    TrackPlayer.playWithReplacePlayList(
                        musicItem,
                        (pluginSearchResultRef?.current?.data ?? [
                            musicItem,
                        ]) as IMusic.IMusicItem[],
                    );
                } else {
                    TrackPlayer.play(musicItem);
                }
            }}
        />
    );
}
