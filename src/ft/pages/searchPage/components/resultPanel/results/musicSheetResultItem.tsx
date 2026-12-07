import SheetItem from "@ft/components/mediaItem/sheetItem";
import React from "react";

interface IMusicSheetResultItemProps {
    item: IMusic.IMusicSheetItem;
    pluginHash: string;
}
export default function MusicSheetResultItem(
    props: IMusicSheetResultItemProps,
) {
    const { item, pluginHash } = props;

    return <SheetItem sheetInfo={item} pluginHash={pluginHash} />;
}
