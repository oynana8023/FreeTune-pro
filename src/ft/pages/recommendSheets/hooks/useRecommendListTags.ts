import { useCallback, useEffect, useState } from "react";

import PluginManager from "@/compat/pluginManager";

export default function (hash: string) {
    const [tags, setTags] =
        useState<IPlugin.IGetRecommendSheetTagsResult | null>(null);

    const query = useCallback(async () => {
        const plugin = PluginManager.getByHash(hash);
        if (plugin) {
            try {
                // 旧协议 getRecommendSheetTags / 上游 getRecommendPlaylistTags
                const result = await PluginManager.callPluginMethod<any>(
                    plugin,
                    ["getRecommendSheetTags", "getRecommendPlaylistTags"],
                    [],
                    null,
                );
                if (!result) {
                    throw new Error();
                }
                setTags(result);
            } catch {
                setTags(null);
            }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    useEffect(() => {
        query();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    return tags;
}
