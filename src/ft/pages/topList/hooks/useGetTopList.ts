import { RequestStateCode } from "@ft/tokens/commonConst";
import { withTimeout } from "@ft/utils/asyncUtils";
import { produce } from "@ft/utils/immutable";
import { useAtom } from "jotai";
import { useCallback } from "react";

import PluginManager from "@/compat/pluginManager";

import { pluginsTopListAtom } from "../store/atoms";

export default function useGetTopList() {
    const [pluginsTopList, setPluginsTopList] = useAtom(pluginsTopListAtom);

    const getTopList = useCallback(
        async (pluginHash: string, force = false) => {
            try {
                // 非强制且有数据/加载中直接返回；force 时忽略缓存重新拉取
                if (
                    !force &&
                    (pluginsTopList[pluginHash]?.data?.length ||
                        pluginsTopList[pluginHash]?.state ===
                            RequestStateCode.PENDING_REST_PAGE)
                ) {
                    return;
                }
                // 获取plugin
                const plugin = PluginManager.getByHash(pluginHash);
                if (!plugin) {
                    return;
                }

                setPluginsTopList(
                    produce(draft => {
                        draft[pluginHash] = {
                            state: RequestStateCode.PENDING_REST_PAGE,
                            data: [],
                        };
                    }),
                );
                const result = await withTimeout(
                    Promise.resolve(plugin?.methods?.getTopLists?.()),
                    8000,
                    [] as Awaited<ReturnType<NonNullable<typeof plugin.methods.getTopLists>>>,
                );
                setPluginsTopList(
                    produce(draft => {
                        draft[pluginHash] = {
                            data: result,
                            state: RequestStateCode.FINISHED,
                        };
                    }),
                );
            } catch {
                setPluginsTopList(
                    produce(draft => {
                        const entry = draft[pluginHash];
                        if (entry) {
                            entry.state = RequestStateCode.ERROR;
                        }
                    }),
                );
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 引用恒定（setter/动画值），写进依赖只会多渲染
        [pluginsTopList],
    );

    return getTopList;
}
