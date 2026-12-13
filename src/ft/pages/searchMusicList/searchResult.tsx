import Empty from "@ft/base/empty";
import MusicItem from "@ft/components/mediaItem/musicItem";
import { FlashList } from "@shopify/flash-list";
import React from "react";

interface ISearchResultProps {
    result: IMusic.IMusicItem[];
    musicSheet?: IMusic.IMusicSheetItem;
}


export default function SearchResult(props: ISearchResultProps) {
    const { result, musicSheet } = props;
    return (
        <FlashList
                drawDistance={800}
            ListEmptyComponent={<Empty />}
            data={result}
            renderItem={({ item }) => (
                <MusicItem musicItem={item} musicSheet={musicSheet} />
            )}
        />
    );
}
