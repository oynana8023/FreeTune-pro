import { unlink, writeFile } from "@dr.pogodin/react-native-fs";
import desktopLyricBridge from "@ft/core/desktopLyricBridge";
import pathConst from "@ft/tokens/pathConst";
import { IAppConfig } from "@ft/types/core/config";
import { IPluginManager } from "@ft/types/core/pluginManager";
import { ITrackPlayer } from "@ft/types/core/trackPlayer";
import { IInjectable } from "@ft/types/infra";
import { checkAndCreateDir } from "@ft/utils/fileUtils";
import LyricParser, { IParsedLrcItem } from "@ft/utils/lrcParser";
import { getMediaExtraProperty, patchMediaExtra } from "@ft/utils/mediaExtra";
import { isSameMediaItem } from "@ft/utils/mediaUtils";
import minDistance from "@ft/utils/minDistance";
import CryptoJs from "crypto-js";
import { atom, getDefaultStore, useAtomValue } from "jotai";

import { Plugin } from "@/compat/pluginManager";
import { player } from '@/core/player';
import { progressAtom } from '@/core/player/store';



interface ILyricState {
    loading: boolean;
    lyrics: IParsedLrcItem[];
    hasTranslation: boolean;
    meta?: Record<string, string>;
}

const defaultLyricState = {
    loading: true,
    lyrics: [],
    hasTranslation: false,
};

const lyricStateAtom = atom<ILyricState>(defaultLyricState);
const currentLyricItemAtom = atom<IParsedLrcItem | null>(null);

/** 前奏 / 纯音乐 / 无歌词时桌面歌词卡片显示的占位文案 */
const NO_LYRIC_PLACEHOLDER = "Free Tune·听见好时光";


class LyricManager implements IInjectable {

    private trackPlayer!: ITrackPlayer;
    /** 当前曲变化订阅（随进程存活） */
    private unsubCurrentMusic?: () => void;
    private appConfig!: IAppConfig;
    private pluginManager!: IPluginManager;

    private lyricParser: LyricParser | null = null;


    get currentLyricItem() {
        return getDefaultStore().get(currentLyricItemAtom);
    }

    get lyricState() {
        return getDefaultStore().get(lyricStateAtom);
    }

    injectDependencies(trackPlayerService: ITrackPlayer, appConfigService: IAppConfig, pluginManager: IPluginManager): void {
        this.trackPlayer = trackPlayerService;
        this.appConfig = appConfigService;
        this.pluginManager = pluginManager;
    }

    setup() {
        // 更新歌词
        this.unsubCurrentMusic = player.subscribeCurrentMusic(musicItem => {
            this.refreshLyric(true, true);

            if (
                musicItem &&
                this.appConfig.getConfig("lyric.showStatusBarLyric")
            ) {
                desktopLyricBridge.setLyric(this.buildIdleLyricFrame(musicItem));
            }
        });

        // 上游进度用 jotai 原子广播（不再有 RNTP 事件总线）
        const store = getDefaultStore();
        store.sub(progressAtom, () => {
            const evt = { position: store.get(progressAtom).position };
            const parser = this.lyricParser;
            if (!parser || !this.trackPlayer.isCurrentMusic(parser.musicItem)) {
                return;
            }

            const currentLyricItem = getDefaultStore().get(currentLyricItemAtom);
            const newLyricItem = parser.getPosition(evt.position);


            if (currentLyricItem?.lrc !== newLyricItem?.lrc) {
                // 更新当前歌词状态
                getDefaultStore().set(currentLyricItemAtom, newLyricItem ?? null);

                // 更新桌面歌词卡片（原文/译文分色显示，译文仅对有译文的歌曲提供；
                // 「单排/双排」由卡片开关控制，双排的第二行优先取译文，无译文时取下一句）
                if (this.appConfig.getConfig("lyric.showStatusBarLyric")) {
                    const lrcItems = parser.getLyricItems();
                    const nextItem = newLyricItem
                        ? lrcItems[newLyricItem.index + 1]
                        : lrcItems[0];
                    desktopLyricBridge.setLyric({
                        original: newLyricItem?.lrc ?? "",
                        translation: newLyricItem?.translation ?? "",
                        hasTranslation: !!parser.hasTranslation,
                        next: nextItem?.lrc ?? "",
                    });
                }
            }
        });


        if (this.appConfig.getConfig("lyric.showStatusBarLyric")) {
            // 卡片样式/文案统一由 bridge 构建，避免两处配置漂移
            desktopLyricBridge.showCard(NO_LYRIC_PLACEHOLDER);
        }

        this.refreshLyric(true);
    }

    associateLyric(musicItem: IMusic.IMusicItem, linkToMusicItem: ICommon.IMediaBase) {
        if (!musicItem || !linkToMusicItem) {
            return false;
        }

        // 如果当前音乐项和关联的音乐项相同，则不需要重新关联
        if (isSameMediaItem(musicItem, linkToMusicItem)) {
            patchMediaExtra(musicItem, {
                associatedLrc: undefined,
            });
            return false;
        } else {
            patchMediaExtra(musicItem, {
                associatedLrc: linkToMusicItem,
            });
            if (this.trackPlayer.isCurrentMusic(musicItem)) {
                this.refreshLyric(false);
            }
            return true;
        }
    }

    unassociateLyric(musicItem: IMusic.IMusicItem) {
        if (!musicItem) {
            return;
        }

        patchMediaExtra(musicItem, {
            associatedLrc: undefined,
        });

        if (this.trackPlayer.isCurrentMusic(musicItem)) {
            this.refreshLyric(false);
        }
    }

    async uploadLocalLyric(musicItem: IMusic.IMusicItem, lyricContent: string, type: "raw" | "translation" = "raw") {
        if (!musicItem) {
            return;
        }

        const platformHash = CryptoJs.MD5(musicItem.platform).toString(
            CryptoJs.enc.Hex,
        );
        const idHash: string = CryptoJs.MD5(musicItem.id).toString(
            CryptoJs.enc.Hex,
        );

        // 检查是否缓存文件夹存在
        await checkAndCreateDir(pathConst.localLrcPath + platformHash);
        await writeFile(pathConst.localLrcPath +
            platformHash +
            "/" +
            idHash +
            (type === "raw" ? "" : ".tran") +
            ".lrc", lyricContent, "utf8");

        if (this.trackPlayer.isCurrentMusic(musicItem)) {
            this.refreshLyric(false, false);
        }
    }

    async removeLocalLyric(musicItem: IMusic.IMusicItem) {
        if (!musicItem) {
            return;
        }

        const platformHash = CryptoJs.MD5(musicItem.platform).toString(
            CryptoJs.enc.Hex,
        );
        const idHash: string = CryptoJs.MD5(musicItem.id).toString(
            CryptoJs.enc.Hex,
        );

        const basePath =
            pathConst.localLrcPath + platformHash + "/" + idHash;

        await unlink(basePath + ".lrc").catch(() => { });
        await unlink(basePath + ".tran.lrc").catch(() => { });

        if (this.trackPlayer.isCurrentMusic(musicItem)) {
            this.refreshLyric(false, false);
        }

    }


    updateLyricOffset(musicItem: IMusic.IMusicItem, offset: number) {
        if (!musicItem) {
            return;
        }

        // 更新歌词偏移
        patchMediaExtra(musicItem, {
            lyricOffset: offset,
        });

        if (this.trackPlayer.isCurrentMusic(musicItem)) {
            this.refreshLyric(true, false);
        }
    }

    /**
     * 无歌词 / 前奏 / 纯音乐时下发给桌面卡片的"空闲帧"。
     * 有歌曲显示「标题 - 歌手」，无歌曲显示占位文案。三处调用共用，避免重复构造。
     */
    private buildIdleLyricFrame(musicItem = this.trackPlayer.currentMusic) {
        return {
            original: musicItem
                ? `${musicItem.title} - ${musicItem.artist}`
                : NO_LYRIC_PLACEHOLDER,
            translation: "",
            hasTranslation: false,
            next: "",
        };
    }

    private setLyricAsLoadingState() {
        getDefaultStore().set(lyricStateAtom, {
            loading: true,
            lyrics: [],
            hasTranslation: false,
        });
        getDefaultStore().set(currentLyricItemAtom, null);
    }

    private setLyricAsNoLyricState() {
        getDefaultStore().set(lyricStateAtom, {
            loading: false,
            lyrics: [],
            hasTranslation: false,
        });
        getDefaultStore().set(currentLyricItemAtom, null);
        if (this.appConfig.getConfig("lyric.showStatusBarLyric")) {
            desktopLyricBridge.setLyric(this.buildIdleLyricFrame());
        }
    }

    private async refreshLyric(skipFetchLyricSourceIfSame: boolean = true, ignoreProgress: boolean = false) {
        const currentMusicItem = this.trackPlayer.currentMusic;

        // 如果没有当前音乐项，重置歌词状态
        if (!currentMusicItem) {
            this.setLyricAsNoLyricState();
            return;
        }

        try {
            let lrcSource: ILyric.ILyricSource | null;

            if (skipFetchLyricSourceIfSame && this.lyricParser && this.trackPlayer.isCurrentMusic(this.lyricParser.musicItem)) {
                lrcSource = this.lyricParser.lyricSource ?? null;
            } else {
                // 重置歌词状态
                this.setLyricAsLoadingState();

                lrcSource = (await this.pluginManager.getByMedia(currentMusicItem)?.methods?.getLyric(currentMusicItem)) ?? null;
            }

            // 切换到其他歌曲了, 直接返回
            if (!this.trackPlayer.isCurrentMusic(currentMusicItem)) {
                return;
            }

            // 如果歌词源不存在，并且开启自动搜索歌词
            if (!lrcSource && this.appConfig.getConfig("lyric.autoSearchLyric")) {
                // 重置歌词状态
                this.setLyricAsLoadingState();

                lrcSource = await this.searchSimilarLyric(currentMusicItem);
            }

            // 切换到其他歌曲了, 直接返回
            if (!this.trackPlayer.isCurrentMusic(currentMusicItem)) {
                return;
            }

            // 如果源不存在，恢复默认设置
            if (!lrcSource) {
                this.setLyricAsNoLyricState();
                this.lyricParser = null;
                return;
            }

            this.lyricParser = new LyricParser(lrcSource.rawLrc!, {
                extra: {
                    offset: (getMediaExtraProperty(currentMusicItem, "lyricOffset") || 0) * -1,
                },
                musicItem: currentMusicItem,
                lyricSource: lrcSource,
                translation: lrcSource.translation,
            });

            getDefaultStore().set(lyricStateAtom, {
                loading: false,
                lyrics: this.lyricParser.getLyricItems(),
                hasTranslation: !!lrcSource.translation,
                meta: this.lyricParser.getMeta(),
            });

            let currentLyric: IParsedLrcItem | null;
            if (ignoreProgress) {
                currentLyric = this.lyricParser.getLyricItems()?.[0] ?? null;
            } else {
                const progress = await this.trackPlayer.getProgress();
                // getProgress 是异步的，等待期间可能已切歌；此时丢弃旧歌的
                // 歌词行，避免它短暂写到新歌上。
                if (!this.trackPlayer.isCurrentMusic(currentMusicItem)) {
                    return;
                }
                currentLyric = this.lyricParser.getPosition(progress.position);
            }
            getDefaultStore().set(currentLyricItemAtom, currentLyric || null);

            if (this.appConfig.getConfig("lyric.showStatusBarLyric")) {
                if (currentLyric) {
                    const items = this.lyricParser.getLyricItems();
                    desktopLyricBridge.setLyric({
                        original: currentLyric.lrc ?? "",
                        translation: currentLyric.translation ?? "",
                        hasTranslation: !!this.lyricParser.hasTranslation,
                        next: items[currentLyric.index + 1]?.lrc ?? "",
                    });
                } else {
                    desktopLyricBridge.setLyric(this.buildIdleLyricFrame());
                }
            }
        } catch {
            if (this.trackPlayer.isCurrentMusic(currentMusicItem)) {
                this.lyricParser = null;
                this.setLyricAsNoLyricState();
            }
        }
    }

    /**
     * 检索最接近的歌词
     * @param musicItem 
     * @returns 
     */
    private async searchSimilarLyric(musicItem: IMusic.IMusicItem) {
        const keyword = musicItem.alias || musicItem.title;
        const plugins = this.pluginManager.getSearchablePlugins("lyric");

        let distance = Infinity;
        let minDistanceMusicItem;
        let targetPlugin: Plugin | null = null;

        for (let plugin of plugins) {
            // 如果插件不是当前音乐的插件，或者当前音乐不是正在播放的音乐，则跳过
            if (
                !this.trackPlayer.isCurrentMusic(musicItem)
            ) {
                return null;
            }

            if (plugin.name === musicItem.platform) {
                // 如果插件是当前音乐的插件，则跳过
                continue;
            }

            const results = await plugin.methods
                .search(keyword, 1, "lyric")
                .catch(() => null);

            // 取前两个
            const firstTwo = results?.data?.slice(0, 2) || [];

            for (let item of firstTwo) {
                if (
                    item.title === keyword &&
                    item.artist === musicItem.artist
                ) {
                    distance = 0;
                    minDistanceMusicItem = item;
                    targetPlugin = plugin;
                    break;
                } else {
                    const dist =
                        minDistance(keyword, musicItem.title) +
                        minDistance(item.artist, musicItem.artist);
                    if (dist < distance) {
                        distance = dist;
                        minDistanceMusicItem = item;
                        targetPlugin = plugin;
                    }
                }
            }

            if (distance === 0) {
                break;
            }
        }

        if (minDistanceMusicItem && targetPlugin) {
            return await targetPlugin.methods
                .getLyric(minDistanceMusicItem)
                .catch(() => null);
        }

        return null;
    }

}

const lyricManager = new LyricManager();
export default lyricManager;


export const useLyricState = () => useAtomValue(lyricStateAtom);
export const useCurrentLyricItem = () => useAtomValue(currentLyricItemAtom);