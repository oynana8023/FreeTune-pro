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


import { runLegacyMigration } from "@ft/core/legacyMigration";
import localMusicSheet from "@ft/core/localMusicSheet";
import lyricManager from "@ft/core/lyricManager";
import musicHistory from "@ft/core/musicHistory";
import Theme from "@ft/theme";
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

let started = false;

/** 业务层接线：幂等，重复调用直接返回 */
export async function bootstrapFreeTune(): Promise<void> {
    if (started) {
        return;
    }
    started = true;

    try {
        // 1. 依赖注入（参数是旧接口形状，compat 对象结构等价，类型上做一次收口）
        // 主题必须在首渲染之后的第一个钩子里恢复：store 初值是亮色，
        // 用户选过夜间/自定义/背景图的偏好都要在这里对齐
        Theme.setup();

        musicHistory.injectDependencies(Config as never);
        lyricManager.injectDependencies(
            TrackPlayer as never,
            Config as never,
            PluginManager as never,
        );

        // 2. 启动各服务
        // 下载成品由 core/localMusic.addFile 直接入库，不再往 legacy 镜像一份
        lyricManager.setup();
        await musicHistory.setup();
        await localMusicSheet.setup();
        // 存量用户的一次性并入：1.0.3.x 的本地曲目不在 core 里，不并进来等于「升级后歌没了」。
        // 后台跑、不阻塞启动；内部幂等（成功才写旗标），失败下次启动重试
        void runLegacyMigration().catch(() => undefined);

        // 3. 悬浮歌词只留上游那一套（core/floatingLyric + 原生浮层）。
        //    我们自研的桌面歌词卡（desktopLyricBridge + lyricUtil）已整体下线：
        //    两套同开会互相盖住，还各自带一条独立的崩溃面。旧开关一次性迁移过来，
        //    之后以 upstream 的 floatingLyric.enabled 为唯一真源。
        try {
            if (
                Config.getConfig<boolean>("lyric.showStatusBarLyric") &&
                !Config.getConfig<boolean>("floatingLyric.enabled")
            ) {
                await floatingLyric.enable();
            }
        } catch (e) {
            trace("迁移悬浮歌词开关失败（无影响）", e);
        }

        // 4. 通知栏五键：歌词键 = 上游悬浮歌词开关
        registerDesktopLyricControl({
            isEnabled: () =>
                Boolean(Config.getConfig("floatingLyric.enabled")),
            setEnabled: async (enabled: boolean) => {
                if (enabled) {
                    // 开启即解锁：锁定态会隐藏浮层上的所有按键，若沿用上次的锁定，
                    // 用户从通知栏/设置打开后又只能去浮层……而浮层是锁死的，
                    // 表现为「怎么点都在上锁」。开关本身就是意图，先解锁再显示。
                    Config.setConfig("floatingLyric.desktop.locked", false);
                    await floatingLyric.enable();
                } else {
                    floatingLyric.disable();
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
