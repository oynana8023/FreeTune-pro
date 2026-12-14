/**
 * 会话内运行日志（只活在本进程内存里，不落盘）
 *
 * 目的：让用户能把「本次打开 App 之后的所有操作与状态变化」一次性导出给开发者，
 * 而不是只有崩溃时才留下一条错误记录。故：
 * - 进 App 起记录：播放 / 切歌 / 队列 / 收藏 / 设置变化 / 插件与通知栏等关键动作
 * - 只活在进程里：切后台 / 锁屏都不清空，回到前台接着记；进程被杀后自然消失，下次启动是新会话
 * - 环形缓冲封顶，长时间后台播放也不会把内存吃光
 *
 * 日志是给人看的自由文本，字段只取「标题 + 歌手」这类展示信息，不写插件变量值。
 */
import { configDefaults } from '@/core/config/types';

import type { ConfigKey, IConfig } from '@/core/config';
import type { IPlayer } from '@/core/player';
import type { IPlaylist } from '@/core/playlist';
import type { MusicItem } from '@/types';

/** 单条记录 */
export interface SessionLogEntry {
    id: number;
    /** 毫秒时间戳 */
    at: number;
    /** 分类：app / player / playlist / config / ui / error */
    tag: string;
    message: string;
}

/** 环形缓冲上限：约 4000 条，正常使用几天都够，异常风暴也不会失控 */
const MAX_ENTRIES = 4000;

export interface SessionLogReportMeta {
    /** 例如 0.0.1 */
    version?: string;
    /** 平台 / 设备摘要，可缺省 */
    platform?: string;
}

export class SessionLog {
    #entries: SessionLogEntry[] = [];
    #seq = 0;
    #listeners = new Set<() => void>();
    #startedAt = Date.now();
    #unsubs: Array<() => void> = [];
    #appStateSub: { remove: () => void } | null = null;

    /** 开始记录：订阅播放 / 队列 / 收藏 / 配置 / 前后台；重复调用不叠加 */
    setup(deps: {
        player: IPlayer;
        playlist: IPlaylist;
        config: IConfig;
    }): void {
        if (this.#unsubs.length > 0) {
            return;
        }
        this.record('app', '会话开始');
        /** 上一次进入 buffering 的时刻；0 表示当前没在缓冲 */
        let bufferingAt = 0;
        const { player, playlist, config } = deps;
        this.#unsubs.push(
            player.subscribeCurrentMusic(item => {
                this.record(
                    'player',
                    item ? `当前曲目：${describe(item)}` : '当前曲目：无',
                );
            }),
            player.subscribePlaybackState(state => {
                /*
                 * 缓冲要带信息才算数：光记「buffering」看不出是开头等首帧还是播到一半断流。
                 * 这里记「播到第几秒」，恢复时再记停了几毫秒——用户说的「播一下卡一下」
                 * 才能对应到具体位置与时长。
                 */
                if (state === 'buffering') {
                    const pos = player.getProgress().position;
                    this.record(
                        'player',
                        `播放状态：buffering（播到 ${(Number(pos) || 0).toFixed(1)}s）`,
                    );
                    bufferingAt = Date.now();
                    return;
                }
                if (bufferingAt && state === 'playing') {
                    this.record(
                        'player',
                        `缓冲结束：停了 ${String(Date.now() - bufferingAt)}ms`,
                    );
                    bufferingAt = 0;
                }
                this.record('player', `播放状态：${state}`);
            }),
            player.subscribeQueue(queue =>
                this.record(
                    'player',
                    `队列变化：${queue.length} 首 · 当前第 ${String(
                        player.getCurrentIndex() + 1,
                    )} 首`,
                ),
            ),
            player.subscribeError(error =>
                this.record(
                    'error',
                    `播放错误：${error.code}${
                        error.item ? ` · ${describe(error.item)}` : ''
                    }`,
                ),
            ),
            playlist.subscribeFavoriteChange(() => {
                const fav = playlist.getFavoriteMusic();
                this.record(
                    'playlist',
                    `收藏变化：${fav.length > 0 ? describe(fav[0]!) : '空'}`,
                );
            })
        );
        // 配置项逐个订阅：日志里能看到用户改了什么设置（值只打标量，不打整份对象）
        // 排除拖动浮层时每帧写回的位置：那是手势噪声，一拖就能把环形缓冲冲掉
        const keys = (Object.keys(configDefaults) as ConfigKey[]).filter(
            key =>
                key !== 'floatingLyric.desktop.positionY' &&
                key !== 'floatingLyric.statusBar.positionY',
        );
        this.#unsubs.push(
            config.subscribe(keys, () => {
                this.record('config', '设置发生变化');
            }),
        );
        // 不再监听前后台：日志只活在进程里，切后台不清空（进程被杀后自然消失）
        this.#appStateSub = null;
    }

    record(tag: string, message: string): void {
        const entry: SessionLogEntry = {
            id: ++this.#seq,
            at: Date.now(),
            tag,
            message,
        };
        this.#entries.push(entry);
        if (this.#entries.length > MAX_ENTRIES) {
            // 丢最早的 1/4，避免每条都 shift
            this.#entries.splice(0, Math.floor(MAX_ENTRIES / 4));
        }
        this.#emit();
    }

    clear(reason?: string): void {
        this.#entries = [];
        this.#seq = 0;
        this.#startedAt = Date.now();
        if (reason) {
            this.record('app', reason);
        } else {
            this.#emit();
        }
    }

    getEntries(): readonly SessionLogEntry[] {
        return this.#entries;
    }

    getStartedAt(): number {
        return this.#startedAt;
    }

    subscribe(cb: () => void): () => void {
        this.#listeners.add(cb);
        return () => {
            this.#listeners.delete(cb);
        };
    }

    /** 导出文本：头部带版本 / 时长，正文一行一条，方便直接贴给开发者 */
    formatReport(meta: SessionLogReportMeta = {}): string {
        const lines: string[] = [];
        lines.push('FreeTune 会话运行日志');
        lines.push(`版本：${meta.version ?? '未知'}`);
        if (meta.platform) {
            lines.push(`平台：${meta.platform}`);
        }
        lines.push(`开始：${formatTime(this.#startedAt)}`);
        lines.push(`导出：${formatTime(Date.now())}`);
        lines.push(`条数：${this.#entries.length}`);
        lines.push('');
        for (const e of this.#entries) {
            lines.push(
                `${formatTime(e.at, true)} [${e.tag}] ${e.message}`,
            );
        }
        return lines.join('\n');
    }

    dispose(): void {
        this.#unsubs.forEach(u => u());
        this.#unsubs = [];
        this.#appStateSub?.remove();
        this.#appStateSub = null;
    }

    #emit(): void {
        this.#listeners.forEach(cb => {
            try {
                cb();
            } catch {
                // 订阅者自身异常不能污染日志
            }
        });
    }
}

/** 单例：启动时 setup，UI 直接读它 */
export const sessionLog = new SessionLog();

function describe(item: MusicItem): string {
    const title = typeof item.title === 'string' ? item.title : '';
    const artist = typeof item.artist === 'string' ? item.artist : '';
    return [title, artist].filter(Boolean).join(' - ') || item.id || '未知曲目';
}

function formatTime(ts: number, withMs = false): string {
    const d = new Date(ts);
    const pad = (n: number) => `${n}`.padStart(2, '0');
    const base = `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
        d.getHours(),
    )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    return withMs ? `${base}.${`${d.getMilliseconds()}`.padStart(3, '0')}` : base;
}
