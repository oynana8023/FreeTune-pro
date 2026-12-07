import React from "react";

import AlbumResultItem from "./albumResultItem";
import ArtistResultItem from "./artistResultItem";
import MusicResultItem from "./musicResultItem";
import MusicSheetResultItem from "./musicSheetResultItem";

const results: Array<{
    key: ICommon.SupportMediaType;
    i18nKey?: string;
    component: React.FC<any>;
}> = [
    {
        key: "music",
        i18nKey: "common.singleMusic",
        component: MusicResultItem,
    },
    {
        key: "album",
        i18nKey: "common.album",
        component: AlbumResultItem,
    },
    {
        key: "artist",
        i18nKey: "common.artist",
        component: ArtistResultItem,
    },
    {
        key: "sheet",
        i18nKey: "common.sheet",
        component: MusicSheetResultItem,
    },
];

const renderMap: Partial<Record<ICommon.SupportMediaType, React.FC<any>>> = {};
results.forEach(_ => (renderMap[_.key] = _.component));

export default results;
export { renderMap };
