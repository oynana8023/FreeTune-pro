import { fetchAlbumSongsFallback } from '@ft/core/albumFallback';
import i18n from '@ft/i18n';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { trace } from '@ft/utils/log';
import Toast from '@ft/utils/toast';
import { useCallback, useEffect, useRef, useState } from 'react';

import Config from '@/compat/appConfig';
import PluginManager from '@/compat/pluginManager';

export default function useAlbumDetail(
    originalAlbumItem: IAlbum.IAlbumItem | null,
) {
    const currentPageRef = useRef(1);

    const [requestState, setRequestState] = useState<RequestStateCode>(
        RequestStateCode.IDLE,
    );
    const [albumItem, setAlbumItem] = useState<IAlbum.IAlbumItemBase | null>(
        originalAlbumItem,
    );
    const [musicList, setMusicList] = useState<IMusic.IMusicItem[]>(
        originalAlbumItem?.musicList ?? [],
    );

    const getAlbumDetail = useCallback(
        async function () {
            // 加载中：直接退出
            if (
                originalAlbumItem === null ||
                requestState === RequestStateCode.FINISHED ||
                requestState === RequestStateCode.PENDING_FIRST_PAGE ||
                requestState === RequestStateCode.PENDING_REST_PAGE
            ) {
                return;
            }

            try {
                if (currentPageRef.current === 1) {
                    setRequestState(RequestStateCode.PENDING_FIRST_PAGE);
                } else {
                    setRequestState(RequestStateCode.PENDING_REST_PAGE);
                }
                const result = await PluginManager.getByMedia(
                    originalAlbumItem,
                )?.methods?.getAlbumInfo?.(
                    originalAlbumItem,
                    currentPageRef.current,
                );

                /*
                 * 音源拿不到专辑（网易云 album 接口常直接 462 人机校验，
                 * 插件吞异常返回空列表）时的兜底：按专辑名走公开聚合接口取歌，
                 * 至少让专辑页不是「出错啦」。只在第一页且确实空的时候兜一次。
                 */
                const fallbackAllowed =
                    Config.getConfig('basic.albumFallbackEnabled') !== false;
                if (
                    currentPageRef.current === 1 &&
                    fallbackAllowed &&
                    (!result?.musicList || result.musicList.length === 0)
                ) {
                    const fallback = await fetchAlbumSongsFallback(
                        String(originalAlbumItem.title ?? ''),
                        originalAlbumItem.artist as string | undefined,
                        String(originalAlbumItem.platform ?? ''),
                    );
                    trace(
                        `[album] fallback ${originalAlbumItem.title} -> ${fallback.length}首`,
                    );
                    if (fallback.length) {
                        // 兜底数据来自第三方公开接口，必须说出来：
                        // 曲目可能缺、顺序可能和官方不一致，不能让它看起来像音源真的返回了
                        Toast.warn(
                            String(i18n.t('album.fallbackNotice' as never)),
                        );
                        setAlbumItem(
                            prev =>
                                ({
                                    ...(prev ?? {}),
                                    title:
                                        (
                                            result?.albumItem as IAlbum.IAlbumItemBase
                                        )?.title ??
                                        prev?.title ??
                                        originalAlbumItem.title,
                                } as IAlbum.IAlbumItemBase),
                        );
                        setMusicList(fallback);
                        setRequestState(RequestStateCode.FINISHED);
                        return;
                    }
                }

                if (!result) {
                    throw new Error();
                }
                if (result?.albumItem) {
                    setAlbumItem(prev => ({
                        ...(prev ?? {}),
                        ...(result.albumItem as IAlbum.IAlbumItemBase),
                        platform: originalAlbumItem.platform,
                    }));
                }
                if (result?.musicList) {
                    setMusicList(prev => {
                        if (currentPageRef.current === 1) {
                            return result?.musicList ?? prev;
                        } else {
                            return [...prev, ...(result.musicList ?? [])];
                        }
                    });
                }
                if (result.isEnd) {
                    setRequestState(RequestStateCode.FINISHED);
                } else {
                    setRequestState(RequestStateCode.PARTLY_DONE);
                }
                currentPageRef.current += 1;
            } catch {
                setRequestState(RequestStateCode.ERROR);
            }
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
        [requestState],
    );

    useEffect(() => {
        getAlbumDetail();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    return [requestState, albumItem, musicList, getAlbumDetail] as const;
}
