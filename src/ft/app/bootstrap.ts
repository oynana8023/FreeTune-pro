/**
 * FreeTune 1.0.4.0 启动序列（表层部分）
 *
 * 上游 `src/app/bootstrap` 已负责引擎侧装配（assembleContainer / 插件 / 播放器 / 主题恢复），
 * 这里只做**我们自己的业务层接线**——顺序与 1.0.3.x 保持一致：
 *
 *   1. 业务服务依赖注入（旧 IInjectable 约定）
 *   2. 业务服务 setup
 *   3. 通知栏「歌词键」→ 桌面悬浮歌词开关（我们的语义，不是打开歌词页）
 */


import desktopLyricBridge from "@ft/core/desktopLyricBridge";
import { runLegacyMigration } from "@ft/core/legacyMigration";
import localMusicSheet from "@ft/core/localMusicSheet";
import lyricManager from "@ft/core/lyricManager";
import musicHistory from "@ft/core/musicHistory";
import { errorLog, trace } from "@ft/utils/log";
import {
    refreshNotificationButtons,
    registerDesktopLyricControl,
    syncNotificationButtons,
} from "@ft/utils/syncNotificationButtons";

import Config from "@/compat/appConfig";
import PluginManager from "@/compat/pluginManager";
import TrackPlayer from "@/compat/trackPlayer";
import { floatingLyric } from "@/core/floatingLyric";

/** 桌面悬浮歌词开关的当前态（配置为唯一真源，卡片状态由 bridge 负责） */
function isDesktopLyricEnabled(): boolean {
    return Boolean(Config.getConfig("lyric.showStatusBarLyric"));
}

let started = false;

/** 业务层接线：幂等，重复调用直接返回 */
export async function bootstrapFreeTune(): Promise<void> {
    if (started) {
        return;
    }
    started = true;

    try {
        // 1. 依赖注入（参数是旧接口形状，compat 对象结构等价，类型上做一次收口）
        desktopLyricBridge.injectDependencies(
            TrackPlayer as never,
            Config as never,
        );
        musicHistory.injectDependencies(Config as never);
        lyricManager.injectDependencies(
            TrackPlayer as never,
            Config as never,
            PluginManager as never,
        );

        // 2. 启动各服务
        desktopLyricBridge.setup();
        // 下载成品由 core/localMusic.addFile 直接入库，不再往 legacy 镜像一份
        lyricManager.setup();
        await musicHistory.setup();
        await localMusicSheet.setup();
        // 存量用户的一次性并入：1.0.3.x 的本地曲目不在 core 里，不并进来等于「升级后歌没了」。
        // 后台跑、不阻塞启动；内部幂等（成功才写旗标），失败下次启动重试
        void runLegacyMigration().catch(() => undefined);

        // 3. 关掉上游自带的悬浮歌词窗口（上游 bootstrap 会 setup 它）：
        //    FreeTune 的悬浮窗由 desktopLyricBridge + 自有原生实现承载，
        //    两套同开会互相盖住，所以这里强制只留我们的一套。
        try {
            floatingLyric.disable();
        } catch (e) {
            trace("关闭上游悬浮歌词失败（无影响）", e);
        }

        // 4. 通知栏五键：歌词键 = 桌面悬浮歌词开关
        registerDesktopLyricControl({
            isEnabled: isDesktopLyricEnabled,
            setEnabled: async (enabled: boolean) => {
                if (enabled) {
                    const ok = await desktopLyricBridge.enable();
                    if (!ok) {
                        // 无悬浮窗权限：开关回弹，交由设置页提示并申请
                        refreshNotificationButtons();
                        return false;
                    }
                } else {
                    desktopLyricBridge.disable();
                }
                refreshNotificationButtons();
                return true;
            },
        });
        syncNotificationButtons();
    } catch (e) {
        // 业务层初始化失败不阻断引擎（音乐仍可播放），但必须留痕
        trace("FreeTune 业务层启动失败");
        errorLog("FreeTune 业务层启动失败", e);
    }
}
