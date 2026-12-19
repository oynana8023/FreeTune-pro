import MusicList from '@ft/components/musicList';
import { loadFreeSongs } from '@ft/core/freeSongs';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { errorLog } from '@ft/utils/log';
import React, { useCallback, useEffect, useState } from 'react';

/**
 * 免费听列表页主体
 *
 * 复用 `core/freeSongs` 聚合层：候选榜 → 剔除付费 / VIP / 试听片段 / 需登录 →
 * 去重洗牌。列表单击起播、长按出歌曲菜单（MusicList 默认行为）。
 */
export default function Body() {
    const [songs, setSongs] = useState<IMusic.IMusicItem[]>([]);
    const [state, setState] = useState(RequestStateCode.PENDING_FIRST_PAGE);

    const load = useCallback(() => {
        setState(RequestStateCode.PENDING_FIRST_PAGE);
        loadFreeSongs()
            .then(({ songs: next, failed }) => {
                setSongs(next);
                setState(
                    failed ? RequestStateCode.ERROR : RequestStateCode.FINISHED,
                );
            })
            .catch(error => {
                errorLog('免费听列表加载失败', String(error));
                setState(RequestStateCode.ERROR);
            });
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <MusicList
            musicList={songs}
            state={state}
            showMoreIcon={false}
            onRetry={load}
        />
    );
}
