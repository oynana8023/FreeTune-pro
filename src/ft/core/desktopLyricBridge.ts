import { showPanel } from "@ft/components/panels/usePanel";
import i18n from "@ft/i18n";
import {
    DESKTOP_LYRIC_DEFAULTS,
    IDesktopLyricPayload,
    default as LyricUtil,
    subscribeDesktopLyric,
} from "@ft/native/lyricUtil";
import { IAppConfig } from "@ft/types/core/config";
import { ITrackPlayer } from "@ft/types/core/trackPlayer";
import { IInjectable } from "@ft/types/infra";
import { errorLog } from "@ft/utils/log";
import Toast from "@ft/utils/toast";
import { musicIsPaused } from "@ft/utils/trackUtils";
import { getDefaultStore } from 'jotai';
import { AppState } from "react-native";

import MusicSheet from "@/compat/musicSheet";
import { player } from '@/core/player';
import { playbackStateAtom } from '@/core/player/store';

/** 歌词字号档位 → dp（与 config 里 lyric.fontSize 的四个枚举一一对应） */
const LYRIC_FONT_SIZE_STEPS: Record<string, number> = {
    small: 16,
    standard: 18,
    large: 22,
    xlarge: 28,
};



/** 桌面歌词最新一帧内容缓存：App 前台隐藏、回后台重建卡片时用于恢复歌词 */
interface ILastLyric {
    original: string;
    translation: string;
    hasTranslation: boolean;
    next?: string;
}

/**
 * 桌面歌词桥接层
 * =================================
 * 负责两件事，把「RN 业务服务」与「原生悬浮卡片」解耦：
 *
 * 1. 下行（JS → 原生）：把播放态、收藏态、样式、锁定状态同步给原生卡片，
 *    让卡片上的播放/暂停、收藏图标始终反映真实状态，样式改动立即生效。
 *
 * 2. 上行（原生 → JS）：订阅原生卡片的控制动作（播放/切歌/收藏/设置/锁定），
 *    转成对 TrackPlayer / MusicSheet / 面板 的调用。
 *
 * 通过依赖注入拿到 trackPlayer 与 appConfig，保持与项目其它 core 服务一致的风格。
 */
class DesktopLyricBridge implements IInjectable {
    private trackPlayer!: ITrackPlayer;
    private appConfig!: IAppConfig;
    private unsub?: () => void;
    private unsubEvent?: () => void;
    private unsubFavorite?: () => void;
    private appStateSub?: { remove(): void };

    /** 最新一帧歌词（含下一句），回后台重建卡片时恢复 */
    private lastLyric: ILastLyric = {
        original: "Free Tune·听见好时光",
        translation: "",
        hasTranslation: false,
        next: "",
    };

    injectDependencies(
        trackPlayerService: ITrackPlayer,
        appConfigService: IAppConfig,
    ) {
        this.trackPlayer = trackPlayerService;
        this.appConfig = appConfigService;
    }

    setup() {
        // ---- 上行：原生卡片控制动作 ----
        this.unsub = subscribeDesktopLyric(payload => {
            this.onAction(payload);
        });

        // 播放态变化时同步播放/暂停图标（上游用 jotai store 广播，不再有 RNTP 事件总线）
        const store = getDefaultStore();
        this.unsubEvent = store.sub(playbackStateAtom, () => {
            LyricUtil.setDesktopPlaying(!musicIsPaused(store.get(playbackStateAtom)));
        });

        // 切歌时同步收藏图标
        // 队列/当前曲变化时同步收藏图标（上游用订阅函数代替事件总线）
        this.unsubFavorite = player.subscribeCurrentMusic(() => {
            this.syncFavorite();
        });

        // ---- App 前台/后台联动 ----
        // 用户明确要求：在自己 App 里不显示悬浮歌词（App 内有自己的播放页歌词，
        // 悬浮卡片会挡内容）；退到桌面/其他 App 时再显示。
        this.appStateSub = AppState.addEventListener("change", state => {
            this.handleAppState(state);
        });
        // 冷启动时如果配置开启，卡片可能在 App 前台被创建 —— 延迟一拍补隐藏。
        // 设置页里刚开启的场景不会受影响：那个过程 AppState 一直 active，不触发 change。
        setTimeout(() => {
            if (
                AppState.currentState === "active" &&
                this.appConfig.getConfig("lyric.showStatusBarLyric")
            ) {
                try {
                    LyricUtil.hideStatusBarLyric();
                } catch { /* 忽略 */ }
            }
        }, 800);

        // 首帧同步一次样式 / 锁定 / 播放 / 收藏
        this.syncAll();
    }

    /**
     * App 前台隐藏、退后台显示。
     * active：App 内部界面自会展示歌词，悬浮卡片只会挡内容 → 隐藏；
     * background：回到桌面/切到其他 App → 用缓存歌词重建卡片。
     */
    private handleAppState(state: string) {
        try {
            const enabled = this.appConfig.getConfig("lyric.showStatusBarLyric");
            if (!enabled) {
                return;
            }
            if (state === "active") {
                LyricUtil.hideStatusBarLyric();
            } else if (state === "background") {
                LyricUtil.showStatusBarLyric(this.lastLyric.original, this.buildShowConfig());
                // 卡片异步创建，延迟一帧补齐歌词与全部状态
                setTimeout(() => {
                    try {
                        LyricUtil.setDesktopLyric(this.lastLyric);
                        this.syncAll();
                    } catch { /* 忽略 */ }
                }, 120);
            }
        } catch (e) {
            errorLog("桌面歌词前后台切换失败", e);
        }
    }

    /**
     * 更新桌面歌词（lyricManager 的唯一入口）：
     * 缓存最新一帧内容，再转发到原生 —— 这样 App 前台隐藏后回后台重建卡片，
     * 歌词不会丢帧回到占位文案。
     */
    setLyric(payload: ILastLyric) {
        this.lastLyric = { ...payload };
        LyricUtil.setDesktopLyric(payload);
    }

    /** 创建/重建悬浮卡片（启动时若配置开启也走这里） */
    showCard(text?: string) {
        // App 前台绝不创建/重建卡片（「App 内不显示歌词」规则）：
        // 否则歌词刷新时会在 App 内凭空弹出一张悬浮卡片且无人隐藏。
        // 回到桌面的重建走 handleAppState(background)，不经过这里。
        if (
            AppState.currentState === "active" &&
            this.appConfig.getConfig("lyric.showStatusBarLyric")
        ) {
            return;
        }
        LyricUtil.showStatusBarLyric(
            text ?? this.lastLyric.original,
            this.buildShowConfig(),
        );
    }

    /** 把全部状态同步到原生卡片。开启桌面歌词后也应调用一次。 */
    syncAll() {
        // 启动早期各服务可能尚未就绪，任何一步失败都不能中断 bootstrap
        try {
            this.syncStyle();
            this.syncLocked();
            this.syncFavorite();
            this.syncDualLine();
            LyricUtil.setDesktopPlaying(
                !musicIsPaused(getDefaultStore().get(playbackStateAtom)),
            );
        } catch (e) {
            errorLog("桌面歌词状态同步失败", e);
        }
    }

    /** 构建创建卡片时的 options（含暖阳样式 + 卡片内设置区文案） */
    /**
     * 把配置里的字号档位换算成原生要的 dp 数值。
     *
     * `lyric.fontSize` 是枚举（small/standard/large/xlarge，对应 16/18/22/28dp），
     * `lyric.desktopFontSize` 才是数字。旧实现把枚举原样透传给原生，
     * Kotlin 侧 `getDouble` 遇到字符串直接抛 UnexpectedNativeTypeException，
     * native 线程崩溃（日志里 "Value for fontSize cannot be cast from String to double"）。
     */
    private resolveFontSize(value: unknown): number {
        if (typeof value === 'number' && Number.isFinite(value)) {
            return value;
        }
        if (typeof value === 'string') {
            const byStep = LYRIC_FONT_SIZE_STEPS[value];
            if (byStep) {
                return byStep;
            }
            // 兼容手写值（"18"、"18px"）
            const parsed = Number.parseFloat(value);
            if (Number.isFinite(parsed)) {
                return parsed;
            }
        }
        return DESKTOP_LYRIC_DEFAULTS.fontSize;
    }

    /** 容错取数值：字符串也能吃进来，避免原生 getDouble 再被字符串炸一次 */
    private resolveNumber(value: unknown, fallback: number): number {
        if (typeof value === 'number' && Number.isFinite(value)) {
            return value;
        }
        if (typeof value === 'string') {
            const parsed = Number.parseFloat(value);
            if (Number.isFinite(parsed)) {
                return parsed;
            }
        }
        return fallback;
    }

    private buildShowConfig() {
        return {
            topPercent: this.resolveNumber(
                this.appConfig.getConfig("lyric.topPercent"),
                DESKTOP_LYRIC_DEFAULTS.topPercent,
            ),
            leftPercent: this.resolveNumber(
                this.appConfig.getConfig("lyric.leftPercent"),
                DESKTOP_LYRIC_DEFAULTS.leftPercent,
            ),
            align: this.appConfig.getConfig("lyric.align"),
            color: this.appConfig.getConfig("lyric.desktopColor") ?? this.appConfig.getConfig("lyric.color"),
            backgroundColor: this.appConfig.getConfig("lyric.backgroundColor"),
            widthPercent: this.resolveNumber(
                this.appConfig.getConfig("lyric.desktopWidth"),
                DESKTOP_LYRIC_DEFAULTS.widthPercent,
            ),
            fontSize: this.resolveFontSize(
                this.appConfig.getConfig("lyric.desktopFontSize") ??
                    this.appConfig.getConfig("lyric.fontSize"),
            ),
            opacity: this.resolveNumber(
                this.appConfig.getConfig("lyric.desktopOpacity"),
                DESKTOP_LYRIC_DEFAULTS.opacity,
            ),
            lyricColor: this.appConfig.getConfig("lyric.desktopColor") ?? DESKTOP_LYRIC_DEFAULTS.color,
            translationColor: this.appConfig.getConfig("lyric.desktopTranslationColor") ?? DESKTOP_LYRIC_DEFAULTS.translationColor,
            presetIndex: this.appConfig.getConfig("lyric.desktopPresetIndex") ?? 0,
            dualLine: !!this.appConfig.getConfig("lyric.desktopDualLine"),
            // 卡片内设置区文案（i18n）
            tPreset: i18n.t("panel.desktopLyricStyle.preset"),
            tCustom: i18n.t("panel.desktopLyricStyle.custom"),
            tOpacity: i18n.t("panel.desktopLyricStyle.opacity"),
            tWidth: i18n.t("panel.desktopLyricStyle.width"),
            tDual: i18n.t("panel.desktopLyricStyle.dual"),
            tSingle: i18n.t("panel.desktopLyricStyle.single"),
            tUnlock: i18n.t("panel.desktopLyricStyle.tapToUnlock"),
            tOriginalColor: i18n.t("panel.desktopLyricStyle.originalColor"),
            tTranslationColor: i18n.t("panel.desktopLyricStyle.translationColor"),
        };
    }

    /**
     * 开启桌面歌词：检查权限 → 写配置 → （仅后台时）创建卡片 → 同步全部状态。
     *
     * App 内不创建卡片：用户在 App 里打开开关时如果立即建卡片，
     * 悬浮卡会先在 App 内闪现、退出后才发现它一直在 —— 与「App 内不显示歌词」
     * 的规则冲突。改为前台只写配置并清掉可能残留的卡片，等 AppState 变为
     * background 时 handleAppState 用缓存歌词自动重建卡片。
     *
     * @returns true=成功开启；false=无权限（调用方负责提示并去申请）
     */
    async enable(): Promise<boolean> {
        const hasPermission = await LyricUtil.checkSystemAlertPermission();
        if (!hasPermission) {
            return false;
        }
        this.appConfig.setConfig("lyric.showStatusBarLyric", true);
        if (AppState.currentState === "active") {
            try {
                LyricUtil.hideStatusBarLyric();
            } catch { /* 忽略 */ }
            return true;
        }
        await LyricUtil.showStatusBarLyric(this.lastLyric.original, this.buildShowConfig());
        // 卡片是异步创建的，延迟一帧再同步状态，确保 setXxx 命中已存在的卡片
        setTimeout(() => this.syncAll(), 120);
        return true;
    }

    /** 关闭桌面歌词 */
    disable() {
        LyricUtil.hideStatusBarLyric();
        this.appConfig.setConfig("lyric.showStatusBarLyric", false);
    }

    /** 配置里的样式变更后调用，立即下发到原生卡片（设置面板外部也会用） */
    syncStyle() {
        // 启动时本方法无条件执行；用对象传参 + 默认值兜底，
        // 避免未配置的新 key (undefined) 变成 null 传给 native 数值参数导致崩溃。
        LyricUtil.setDesktopStyle({
            color: this.appConfig.getConfig("lyric.desktopColor") ?? DESKTOP_LYRIC_DEFAULTS.color,
            translationColor: this.appConfig.getConfig("lyric.desktopTranslationColor") ?? DESKTOP_LYRIC_DEFAULTS.translationColor,
            fontSize: this.appConfig.getConfig("lyric.desktopFontSize") ?? DESKTOP_LYRIC_DEFAULTS.fontSize,
            opacity: this.appConfig.getConfig("lyric.desktopOpacity") ?? DESKTOP_LYRIC_DEFAULTS.opacity,
        });
        LyricUtil.setStatusBarLyricWidth(
            this.appConfig.getConfig("lyric.desktopWidth") ?? DESKTOP_LYRIC_DEFAULTS.widthPercent,
        );
    }

    /** 同步单排/双排开关到卡片（双排=同时显示两行歌词） */
    syncDualLine() {
        LyricUtil.setShowTranslation(
            !!this.appConfig.getConfig("lyric.desktopDualLine"),
        );
    }

    syncLocked() {
        LyricUtil.setDesktopLocked(
            this.appConfig.getConfig("lyric.desktopLocked") ?? false,
        );
    }

    /** 设置锁定态（设置页开关 / 外部调用），写配置并下发原生 */
    setLocked(locked: boolean) {
        this.appConfig.setConfig("lyric.desktopLocked", !!locked);
        LyricUtil.setDesktopLocked(!!locked);
    }

    private syncFavorite() {
        try {
            const musicItem = this.trackPlayer.currentMusic;
            if (!musicItem) {
                LyricUtil.setDesktopFavorite(false);
                return;
            }
            LyricUtil.setDesktopFavorite(
                MusicSheet.isFavorite(musicItem),
            );
        } catch (e) {
            errorLog("桌面歌词收藏态同步失败", e);
            LyricUtil.setDesktopFavorite(false);
        }
    }

    private async onAction(payload: IDesktopLyricPayload) {
        const { action, value } = payload;
        try {
            switch (action) {
            case "playPause": {
                const state = getDefaultStore().get(playbackStateAtom);
                if (musicIsPaused(state)) {
                    await player.play();
                } else {
                    await player.pause();
                }
                break;
            }
            case "next":
                await this.trackPlayer.skipToNext();
                break;
            case "prev":
                await this.trackPlayer.skipToPrevious();
                break;
            case "favorite": {
                const musicItem = this.trackPlayer.currentMusic;
                if (!musicItem) {
                    Toast.warn(i18n.t("desktopLyric.noCurrentSong"));
                    break;
                }
                if (MusicSheet.isFavorite(musicItem)) {
                    await MusicSheet.removeMusic(
                        MusicSheet.defaultSheet.id,
                        musicItem,
                    );
                    LyricUtil.setDesktopFavorite(false);
                } else {
                    await MusicSheet.addMusic(
                        MusicSheet.defaultSheet.id,
                        musicItem,
                    );
                    LyricUtil.setDesktopFavorite(true);
                }
                break;
            }
            case "close":
                this.disable();
                break;
            case "settings":
                showPanel("DesktopLyricStyle");
                break;
            case "customColor": {
                const target = value === "translation" ? "translation" : "original";
                const current = target === "translation"
                    ? (this.appConfig.getConfig("lyric.desktopTranslationColor") ?? DESKTOP_LYRIC_DEFAULTS.translationColor)
                    : (this.appConfig.getConfig("lyric.desktopColor") ?? DESKTOP_LYRIC_DEFAULTS.color);
                showPanel("ColorPicker", {
                    defaultColor: current,
                    closePanelWhenSelected: false,
                    onSelected: (selected: any) => {
                        try {
                            const hex = typeof selected?.hex === "function"
                                ? selected.hex().toString()
                                : String(selected);
                            if (target === "translation") {
                                this.appConfig.setConfig("lyric.desktopTranslationColor", hex);
                            } else {
                                this.appConfig.setConfig("lyric.desktopColor", hex);
                                this.appConfig.setConfig("lyric.desktopPresetIndex", -1);
                            }
                            this.syncStyle();
                        } catch (e) {
                            errorLog("桌面歌词自定义色失败", e);
                        }
                    },
                });
                break;
            }
            case "fontSizeChanged":
                if (typeof value === "number") {
                    this.appConfig.setConfig("lyric.desktopFontSize", value);
                }
                break;
            case "opacityChanged":
                if (typeof value === "number") {
                    this.appConfig.setConfig("lyric.desktopOpacity", value);
                }
                break;
            case "widthChanged":
                if (typeof value === "number") {
                    this.appConfig.setConfig("lyric.desktopWidth", value);
                }
                break;
            case "dualLineChanged":
                this.appConfig.setConfig("lyric.desktopDualLine", !!value);
                break;
            case "presetChanged":
                if (typeof payload.presetIndex === "number") {
                    this.appConfig.setConfig("lyric.desktopPresetIndex", payload.presetIndex);
                }
                if (payload.color) {
                    this.appConfig.setConfig("lyric.desktopColor", payload.color);
                }
                if (payload.translationColor) {
                    this.appConfig.setConfig("lyric.desktopTranslationColor", payload.translationColor);
                }
                break;
            case "lockChanged":
                this.appConfig.setConfig("lyric.desktopLocked", !!payload.locked);
                break;
            case "positionChanged":
                // 拖动结束写回位置：App 前台隐藏再回后台重建卡片时位置不丢
                if (typeof payload.leftPercent === "number") {
                    this.appConfig.setConfig("lyric.leftPercent", payload.leftPercent);
                }
                if (typeof payload.topPercent === "number") {
                    this.appConfig.setConfig("lyric.topPercent", payload.topPercent);
                }
                break;
            // lockedTap 已移除：锁定态误触完全静默，不再弹任何提示，
            // 避免看小说等场景下误触导致反复弹窗。解锁改为在悬浮窗上长按。
            }
        } catch (e) {
            errorLog("桌面歌词控制失败", e);
        }
    }

    teardown() {
        this.unsub?.();
        this.unsubEvent?.();
        this.unsubFavorite?.();
        this.appStateSub?.remove();
    }
}

const desktopLyricBridge = new DesktopLyricBridge();
export default desktopLyricBridge;
