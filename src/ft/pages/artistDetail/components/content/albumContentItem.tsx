import AlbumItem from "@ft/components/mediaItem/albumItem";
import React from "react";

interface IAlbumContentProps {
    item: IAlbum.IAlbumItem;
}
export default function AlbumContentItem(props: IAlbumContentProps) {
    const { item } = props;
    return <AlbumItem albumItem={item} />;
}
