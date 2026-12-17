import { canUseVendorAbility } from '@ft/core/vendor';
import i18n from '@ft/i18n';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { isSameMediaItem } from '@ft/utils/mediaUtils';
import { atom, getDefaultStore, useAtomValue } from 'jotai';
import { useCallback, useEffect, useRef } from 'react';

import PluginManager from '@/compat/pluginManager';
import { effectiveSourceItem } from '@/core/player';

import type { Comment, PaginationResponse } from '@/types';

const commentsAtom = atom<{
    mediaItem: ICommon.IMediaBase | null;
    comments: IMedia.IComment[];
    page: number;
    state: RequestStateCode;
}>({
    mediaItem: null,
    comments: [],
    page: 1,
    state: RequestStateCode.PENDING_FIRST_PAGE,
});

/** 评论失败的具体原因，给空态直接展示用 */
export const commentsErrorAtom = atom<string>('');

/** 用户手动指定的评论源平台（空串=跟随歌曲所属音源） */
export const commentSourceAtom = atom<string>('');

export default function useComments(mediaItem: ICommon.IMediaBase) {
    const mountedRef = useRef(true);
    const commentsValue = useAtomValue(commentsAtom);

    useEffect(() => {
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const getComments = useCallback(async () => {
        const currentCommentsInfo = getDefaultStore().get(commentsAtom);
        let { comments, page, state } = currentCommentsInfo;

        let nextPage = page;
        let nextComments: IMedia.IComment[] = [];

        // 如果不是同一首歌，就重置评论
        if (!isSameMediaItem(mediaItem, currentCommentsInfo.mediaItem)) {
            nextPage = 1;
            nextComments = [];
        } else {
            // 如果是同一首歌，判断状态
            if (
                state === RequestStateCode.PENDING_FIRST_PAGE ||
                state === RequestStateCode.PENDING_REST_PAGE
            ) {
                return; // 正在加载中，直接返回
            }

            // 如果是 Finished 状态 直接返回
            if (state === RequestStateCode.FINISHED) {
                return;
            }

            if (state === RequestStateCode.ERROR) {
                // 出错状态，从当前页继续请求
                nextPage = page;
            } else {
                // 其他状态，从下一页开始请求
                nextPage = page + 1;
            }

            nextComments = comments;
        }

        if (!mediaItem) {
            return;
        }

        /*
         * 换源之后实际出声的是别家的同曲：评论必须按「实际出声那条」的 id 去要。
         * 拿原平台歌名去搜（插件内部的兜底）只是猜，冷门曲和同名曲都搜不准，
         * 用户就会看到「评论为空」却不知道为什么。这里只换请求身份，不改 UI 展示的条目。
         */
        const commentTarget = effectiveSourceItem(
            mediaItem as never,
        ) as typeof mediaItem;

        // 协议 v2：插件声明该平台没有评论能力时直接给明确原因，不再发出注定失败的请求
        if (
            !getDefaultStore().get(commentSourceAtom) &&
            !canUseVendorAbility(mediaItem as any, 'comment')
        ) {
            getDefaultStore().set(
                commentsErrorAtom,
                i18n.t('comments.vendorUnsupported'),
            );
            getDefaultStore().set(commentsAtom, {
                mediaItem,
                comments: [],
                page: 1,
                state: RequestStateCode.ERROR,
            });
            return;
        }

        const selected = getDefaultStore().get(commentSourceAtom);
        const allPlugins = PluginManager.getSortedPlugins().filter(
            p => p.enabled,
        );
        const candidates = selected
            ? allPlugins.filter(p => p.platform === selected)
            : [PluginManager.getByMedia(mediaItem)].filter(Boolean);
        const usable = (candidates as any[]).filter(
            p => p && p.methods && (p.methods as any).getMusicComments,
        );
        if (!usable.length) {
            getDefaultStore().set(commentsErrorAtom, '当前音源不支持评论');
            getDefaultStore().set(commentsAtom, {
                mediaItem,
                comments: nextComments,
                page: nextPage,
                state: RequestStateCode.ERROR,
            });
            return;
        }

        getDefaultStore().set(commentsAtom, {
            mediaItem,
            comments,
            page: nextPage,
            state:
                nextPage === 1
                    ? RequestStateCode.PENDING_FIRST_PAGE
                    : RequestStateCode.PENDING_REST_PAGE,
        });

        try {
            let result: PaginationResponse<Comment> = {
                data: [],
                isEnd: true,
            } as PaginationResponse<Comment>;
            const reasons: string[] = [];
            for (const candidate of usable as any[]) {
                try {
                    const got = await candidate.methods.getMusicComments(
                        commentTarget as any,
                        nextPage,
                    );
                    if (got && (got.data || []).length) {
                        result = got;
                        break;
                    }
                    result = got;
                } catch (e) {
                    reasons.push(
                        `${candidate.platform}: ${(e as any)?.message || e}`,
                    );
                }
            }
            if (!(result.data || []).length && reasons.length) {
                throw new Error(reasons.join(' / '));
            }

            // 酷狗评论接口必须带登录 token，否则接口报错、插件吞异常返回空数组。
            // 首屏空结果时补推一次登录态再重试，覆盖「App 已登录但插件没拿到 cookie」。
            if (
                nextPage === 1 &&
                (result.data || []).length === 0 &&
                (mediaItem as any).source === 'kugou-lite'
            ) {
                try {
                    const {
                        pushCookieToPlugin,
                    } = require('@/ft/extensions/kugouLite');
                    pushCookieToPlugin();
                    result = await (usable[0] as any).methods.getMusicComments(
                        commentTarget as any,
                        nextPage,
                    );
                } catch {
                    // 扩展包未安装等情况：保持空结果
                }
            }

            // 查看是否是同一首歌
            getDefaultStore().set(commentsErrorAtom, '');
            if (
                mountedRef.current &&
                isSameMediaItem(
                    mediaItem,
                    getDefaultStore().get(commentsAtom).mediaItem,
                )
            ) {
                nextComments = nextComments.concat(result.data || []);

                getDefaultStore().set(commentsAtom, {
                    mediaItem,
                    comments: nextComments,
                    page: nextPage,
                    state:
                        result.isEnd === false
                            ? RequestStateCode.PARTLY_DONE
                            : RequestStateCode.FINISHED,
                });
            }
        } catch (error) {
            let message = (error as any)?.message || String(error) || '';
            // 酷狗评论依赖插件里的登录态：首次失败时把本机 cookie 补推一次再重试
            if (mediaItem.platform === 'kugou-lite') {
                try {
                    const { pushCookieToPlugin } = await import(
                        '@/ft/extensions/kugouLite'
                    );
                    pushCookieToPlugin();
                    const retry = await (
                        usable[0] as any
                    ).methods.getMusicComments(mediaItem as any, nextPage);
                    if (retry?.data?.length) {
                        getDefaultStore().set(commentsErrorAtom, '');
                        getDefaultStore().set(commentsAtom, {
                            mediaItem,
                            comments: nextComments.concat(retry.data),
                            page: nextPage,
                            state:
                                retry.isEnd === false
                                    ? RequestStateCode.PARTLY_DONE
                                    : RequestStateCode.FINISHED,
                        });
                        return;
                    }
                } catch (retryError) {
                    message = (retryError as any)?.message || message;
                }
            }
            getDefaultStore().set(commentsErrorAtom, message);
            getDefaultStore().set(commentsAtom, {
                mediaItem,
                comments: nextComments,
                page: nextPage,
                state: RequestStateCode.ERROR,
            });
        }
    }, [mediaItem]);

    useEffect(() => {
        getComments();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    /** 切换评论源后从头拉一遍 */
    const reload = useCallback(() => {
        getDefaultStore().set(commentsAtom, {
            mediaItem: null,
            comments: [],
            page: 1,
            state: RequestStateCode.PENDING_FIRST_PAGE,
        });
        getComments();
    }, [getComments]);

    return [
        commentsValue.state,
        commentsValue.comments,
        getComments,
        reload,
    ] as const;
}
