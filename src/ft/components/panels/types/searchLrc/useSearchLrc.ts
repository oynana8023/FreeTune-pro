import { RequestStateCode } from "@ft/tokens/commonConst";
import { devLog, errorLog } from "@ft/utils/log";
import { useCallback, useRef } from "react";

import PluginManager from "@/compat/pluginManager";

import searchResultStore from "./searchResultStore";

import type { ILegacyPlugin } from "@ft/core/legacyPlugin";

export default function useSearchLrc() {
    // 当前正在搜索
    const currentQueryRef = useRef<string>("");

    /**
     * query: 搜索词
     * queryPage: 搜索页码
     * pluginHash: 搜索条件
     */
    const search = useCallback(async function (
        query?: string,
        queryPage?: number,
        pluginHash?: string,
    ) {
        /** 如果没有指定插件，就用所有插件搜索 */
        let plugins: ILegacyPlugin[] = [];
        if (pluginHash) {
            const tgtPlugin = PluginManager.getByHash(pluginHash);
            tgtPlugin && (plugins = [tgtPlugin]);
        } else {
            plugins = PluginManager.getSearchablePlugins("lyric");
        }
        if (plugins.length === 0) {
            searchResultStore.setValue({
                ...searchResultStore.getValue(),
                data: {},
            });
            return;
        }
        // 使用选中插件搜素
        plugins.forEach(async plugin => {
            const _platform = plugin.platform;
            const _hash = plugin.hash;
            if (!_platform || !_hash) {
                // 插件无效，此时直接进入结果页
                searchResultStore.setValue({
                    ...searchResultStore.getValue(),
                    data: {},
                });
                return;
            }

            // 上一份搜索结果
            const lastPluginResult =
                searchResultStore.getValue().data[plugin.hash];
            /** 上一份搜索还没返回/已经结束 */
            if (
                (lastPluginResult?.state ===
                    RequestStateCode.PENDING_FIRST_PAGE ||
                    lastPluginResult?.state === RequestStateCode.PENDING_REST_PAGE ||
                    lastPluginResult?.state === RequestStateCode.FINISHED) &&
                undefined === query
            ) {
                return;
            }

            // 是否是一次新的搜索
            const newSearch =
                query ||
                lastPluginResult?.page === undefined ||
                queryPage === 1;

            // 本次搜索关键词
            currentQueryRef.current = query =
                query ?? searchResultStore.getValue().query ?? "";

            /** 搜索的页码 */
            const page =
                queryPage ?? newSearch ? 1 : (lastPluginResult?.page ?? 0) + 1;
            try {
                {
                    const prev = searchResultStore.getValue();
                    searchResultStore.setValue({
                        ...prev,
                        data: {
                            ...prev.data,
                            [_hash]: {
                                state: newSearch
                                    ? RequestStateCode.PENDING_FIRST_PAGE
                                    : RequestStateCode.PENDING_REST_PAGE,
                                data: newSearch ? [] : prev.data[_hash]?.data ?? [],
                                page,
                            },
                        },
                    });
                }
                const result = await plugin?.methods?.search?.(
                    query,
                    page,
                    "lyric",
                );
                /** 如果搜索结果不是本次结果 */
                if (currentQueryRef.current !== query) {
                    return;
                }
                /** 切换到结果页 */
                if (!result) {
                    throw new Error("搜索结果为空");
                }
                {
                    const prev = searchResultStore.getValue();
                    const prevPluginResult = prev.data[_hash] ?? {
                        state: RequestStateCode.FINISHED,
                        data: [],
                        page: 0,
                    };
                    const currResult: ILyric.ILyricItem[] = result.data ?? [];
                    searchResultStore.setValue({
                        ...prev,
                        data: {
                            ...prev.data,
                            [_hash]: {
                                state: RequestStateCode.FINISHED,
                                page,
                                data: newSearch
                                    ? currResult
                                    : (prevPluginResult?.data ?? []).concat(currResult),
                            },
                        },
                    });
                }
            } catch (e: unknown) {
                errorLog("搜索失败", (e as Error | undefined)?.message);
                devLog(
                    "error",
                    "搜索失败",
                    `Plugin: ${plugin.platform} Query: ${query} Page: ${page}`,
                    e,
                    (e as Error | undefined)?.message,
                );
                /** 如果搜索结果不是本次结果 */
                if (currentQueryRef.current !== query) {
                    return;
                }
                {
                    const prev = searchResultStore.getValue();
                    const prevPluginResult = prev.data[_hash] ?? {
                        state: RequestStateCode.FINISHED,
                        data: [],
                        page: 0,
                    };
                    searchResultStore.setValue({
                        ...prev,
                        data: {
                            ...prev.data,
                            [_hash]: {
                                ...prevPluginResult,
                                state: RequestStateCode.FINISHED,
                            },
                        },
                    });
                }
            }
        });
    },
    []);

    return search;
}
