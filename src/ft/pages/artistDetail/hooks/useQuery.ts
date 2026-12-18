import { RequestStateCode } from '@ft/tokens/commonConst';
import { produce } from '@ft/utils/immutable';
import { errorLog } from '@ft/utils/log';
import { useAtom } from 'jotai';
import { useCallback } from 'react';

import PluginManager from '@/compat/pluginManager';

import { queryResultAtom } from '../store/atoms';

export default function useQueryArtist(pluginHash: string) {
    const [queryResults, setQueryResults] = useAtom(queryResultAtom);

    const queryArtist = useCallback(
        async (
            artist: IArtist.IArtistItem,
            page?: number,
            type: IArtist.ArtistMediaType = 'music',
        ) => {
            // 跨源混排：优先按条目 platform 反查来源插件，回退路由带入的 pluginHash
            const plugin =
                PluginManager.getByPlatform(artist.platform) ??
                PluginManager.getByHash(pluginHash);

            const prevResult = queryResults[type];
            if (
                prevResult?.state === RequestStateCode.PENDING_FIRST_PAGE ||
                prevResult?.state === RequestStateCode.PENDING_REST_PAGE ||
                prevResult?.state === RequestStateCode.FINISHED
            ) {
                return;
            }
            page = page ?? (prevResult?.page ?? 0) + 1;
            try {
                setQueryResults(
                    produce(draft => {
                        draft[type]!.state =
                            page === 1
                                ? RequestStateCode.PENDING_FIRST_PAGE
                                : RequestStateCode.PENDING_REST_PAGE;
                    }),
                );
                const result = await plugin?.methods?.getArtistWorks?.(
                    artist,
                    page,
                    type,
                );
                setQueryResults(
                    produce(draft => {
                        draft[type]!.page = page;
                        draft[type]!.state =
                            result?.isEnd === false
                                ? RequestStateCode.PARTLY_DONE
                                : RequestStateCode.FINISHED;
                        if (page === 1) {
                            // 首页
                            draft[type]!.data = result?.data ?? [];
                        } else {
                            draft[type]!.data = [
                                ...(draft[type]!.data ?? []),
                                ...(result?.data ?? []),
                            ] as (typeof draft)[typeof type]['data'];
                        }
                    }),
                );
            } catch (e) {
                errorLog('拉取作者信息失败', e);
                setQueryResults(
                    produce(draft => {
                        draft[type]!.state = RequestStateCode.ERROR;
                    }),
                );
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
        [queryResults],
    );

    return queryArtist;
}
