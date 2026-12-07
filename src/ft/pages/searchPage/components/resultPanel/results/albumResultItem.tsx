import AlbumItem from "@ft/components/mediaItem/albumItem";
import React from "react";

interface IAlbumResultsProps {
    item: IAlbum.IAlbumItem;
    index: number;
}

export default function AlbumResultItem(props: IAlbumResultsProps) {
    const { item: albumItem } = props;

    return <AlbumItem albumItem={albumItem} />;
}
