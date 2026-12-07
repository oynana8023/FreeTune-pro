import MusicItem from "@ft/components/mediaItem/musicItem";
import React from "react";

interface IMusicContentProps {
    item: IMusic.IMusicItem;
}
export default function MusicContentItem(props: IMusicContentProps) {
    const { item } = props;
    return <MusicItem musicItem={item} />;
}
