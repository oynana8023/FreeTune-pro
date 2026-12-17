import { musicHistorySheetId } from '@ft/tokens/commonConst';
import { safeParse, safeStringify } from '@ft/utils/jsonUtil';
import { isSameMediaItem } from '@ft/utils/mediaUtils';
import { getStorage } from '@ft/utils/storage';
import { atom, getDefaultStore, useAtomValue } from 'jotai';

import { getOrCreateMMKV } from '@/infra/storage';

import appMeta from './appMeta';

import type { IAppConfig } from '@ft/types/core/config';
import type { IMusicHistory } from '@ft/types/core/musicHistory.js';
import type { IInjectable } from '@ft/types/infra';

/** 归一化：全角/空格/大小写/常见标点差异，不影响「是不是同一首」的判断 */
function normText(value?: string) {
    return String(value ?? '')
        .toLowerCase()
        .replace(/\s+/g, '')
        .replace(/[·・、,，.。!！?？'"“”‘’()（）[\]【】]/g, '');
}

/**
 * 跨源同一首歌。
 *
 * 为什么不能只用 platform@id：同一首《天龙八部之宿敌》从网易云播一次、从酷狗换源再播一次，
 * 两个 platform 不同，`isSameMediaItem` 判不出来，播放记录里就会并列两条一模一样的歌。
 * 判据用「歌名 + 歌手完全一致，且时长相差 ≤5s（两边都有时长时）」——翻唱/现场版标题或时长会有差异，
 * 宁可漏合并，也不把不同的歌并成一条。
 */
function isLikelySameSong(a: IMusic.IMusicItem, b: IMusic.IMusicItem) {
    if (isSameMediaItem(a, b)) return true;
    if (!a.title || !b.title) return false;
    if (normText(a.title) !== normText(b.title)) return false;
    if (normText(a.artist) !== normText(b.artist)) return false;
    const da = Number(a.duration) || 0;
    const db = Number(b.duration) || 0;
    if (da > 0 && db > 0 && Math.abs(da - db) > 5) return false;
    return true;
}

const musicHistoryAtom = atom<IMusic.IMusicItem[]>([]);

/** 播放时间戳单独存一张表：history 存的是歌本身，不能往里塞业务字段（插件也会回写 item） */
const HISTORY_TIME_KEY = 'historyTimes';
const itemKey = (item: IMusic.IMusicItem) => `${item.platform}@${item.id}`;

function readHistoryTimes(): Record<string, number> {
    return (
        (safeParse(
            musicHistoryStore.getString(HISTORY_TIME_KEY) ?? '{}',
        ) as Record<string, number>) ?? {}
    );
}

/** 某首歌上次播放时间（毫秒），老数据没有则返回 0 */
export function getHistoryPlayedAt(item: IMusic.IMusicItem): number {
    return readHistoryTimes()[itemKey(item)] ?? 0;
}
const musicHistoryStore = getOrCreateMMKV('music.MusicHistory');

class MusicHistory implements IMusicHistory, IInjectable {
    private configService!: IAppConfig;

    injectDependencies(configService: IAppConfig): void {
        this.configService = configService;
    }

    get history() {
        return getDefaultStore().get(musicHistoryAtom);
    }

    async setup() {
        if (appMeta.historySheetVersion < 1) {
            await this.migrateToMMKV();
        }

        let history =
            (safeParse(
                musicHistoryStore.getString('history') ?? '[]',
            ) as IMusic.IMusicItem[]) ?? [];
        // 老数据里可能已经躺了跨源重复条目：装载时顺手合并一次，列表不再出现两条一模一样的歌
        if (history.length > 1) {
            const kept: IMusic.IMusicItem[] = [];
            history.forEach(item => {
                if (!item) return;
                if (kept.some(prev => isLikelySameSong(prev, item))) return;
                kept.push(item);
            });
            if (kept.length !== history.length) {
                history = kept;
                musicHistoryStore.set('history', safeStringify(kept));
            }
        }
        getDefaultStore().set(musicHistoryAtom, history);
    }

    async addMusic(musicItem: IMusic.IMusicItem) {
        const newMusicHistory = [
            musicItem,
            ...this.history.filter(item => !isLikelySameSong(item, musicItem)),
        ].slice(0, this.configService.getConfig('basic.maxHistoryLen') ?? 50);

        // 记下这次播放时间，并按新列表裁剪掉已淘汰条目的时间戳，防止表无限增长
        const times = readHistoryTimes();
        times[itemKey(musicItem)] = Date.now();
        const keep = new Set(newMusicHistory.map(itemKey));
        Object.keys(times).forEach(k => {
            if (!keep.has(k)) delete times[k];
        });
        musicHistoryStore.set(HISTORY_TIME_KEY, safeStringify(times));

        musicHistoryStore.set('history', safeStringify(newMusicHistory));
        getDefaultStore().set(musicHistoryAtom, newMusicHistory);
    }

    async removeMusic(musicItem: IMusic.IMusicItem) {
        const newMusicHistory = this.history.filter(
            item => !isSameMediaItem(item, musicItem),
        );

        musicHistoryStore.set('history', safeStringify(newMusicHistory));
        getDefaultStore().set(musicHistoryAtom, newMusicHistory);
    }

    async clearMusic() {
        musicHistoryStore.set('history', safeStringify([]));
        getDefaultStore().set(musicHistoryAtom, []);
    }

    async setHistory(newHistory: IMusic.IMusicItem[]) {
        musicHistoryStore.set('history', safeStringify(newHistory));
        getDefaultStore().set(musicHistoryAtom, newHistory);
    }

    async migrateToMMKV() {
        const history = await getStorage<IMusic.IMusicItem[]>(
            musicHistorySheetId,
        );
        if (history?.length) {
            musicHistoryStore.set('history', safeStringify(history));
        }
        appMeta.setHistorySheetVersion(1);
    }
}

export function useMusicHistory() {
    return useAtomValue(musicHistoryAtom);
}

const musicHistory = new MusicHistory();
export default musicHistory;
