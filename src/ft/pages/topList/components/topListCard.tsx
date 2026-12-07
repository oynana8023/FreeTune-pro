import ImageBtn from "@ft/base/imageBtn";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { GRID_GUTTER } from "@ft/tokens/uiTokens";
import {
    getCachedTopListCover,
    resolveTopListCover,
} from "@ft/utils/topListCover";
import React, { useEffect, useState } from "react";

import PluginManager from "@/compat/pluginManager";


interface ITopListCardProps {
    pluginHash: string;
    item: IMusic.IMusicSheetItemBase;
}

/**
 * 榜单卡片：与「推荐歌单」同款网格样式。
 * 封面优先榜单自身 logo；无图/默认图时取榜单第一首歌封面（含缓存，秒出）。
 */
export default function TopListCard(props: ITopListCardProps) {
    const { pluginHash, item } = props;
    const navigate = useNavigate();
    const [cover, setCover] = useState<string | undefined>(
        () => getCachedTopListCover(item) ?? item.coverImg ?? item.artwork,
    );

    useEffect(() => {
        let alive = true;
        // 先用自身封面/缓存秒出
        const own = item.coverImg ?? item.artwork;
        setCover(getCachedTopListCover(item) ?? own);
        const plugin = PluginManager.getByHash(pluginHash);
        if (plugin) {
            resolveTopListCover(plugin, item)
                .then(c => {
                    if (alive && c) setCover(c);
                })
                .catch(() => {});
        }
        return () => {
            alive = false;
        };
    }, [pluginHash, item]);

    return (
        <ImageBtn
            fluid
            style={{
                marginBottom: GRID_GUTTER,
                // 与推荐歌单同款 gutter：列宽内缩，卡片之间留出固定 12dp
                paddingHorizontal: GRID_GUTTER / 2,
            }}
            uri={cover}
            title={item.title}
            onPress={() =>
                navigate(ROUTE_PATH.TOP_LIST_DETAIL, {
                    pluginHash,
                    topList: item,
                })
            }
        />
    );
}
