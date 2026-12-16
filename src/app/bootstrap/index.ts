/**
 * 启动序列：装配 container，再执行 pluginManager 和 player 的 setup
 * 同步装配与主题恢复在首次渲染前完成；异步 setup 不阻塞首屏，插件列表由 pluginsAtom 反应式更新
 */
import { AppState } from 'react-native';

import { appWidget } from '@/core/appWidget';
import { audioEffect } from '@/core/audioEffect';
import { config } from '@/core/config';
import { diagnostics } from '@/core/diagnostics';
import { download } from '@/core/download';
import { floatingLyric } from '@/core/floatingLyric';
import { history } from '@/core/history';
import { lyric } from '@/core/lyric';
import { mediaLibrary } from '@/core/mediaLibrary';
import { player } from '@/core/player';
import { setPlaybackIssue } from '@/core/player/store';
import { playlist } from '@/core/playlist';
import { pluginManager } from '@/core/plugin';
import { sessionLog } from '@/core/sessionLog';
import { sessionLyric } from '@/core/sessionLyric';
import { sleepTimer } from '@/core/sleepTimer';
import { openGate } from '@/ft/core/gates';
import { showLoginNoticeOnce } from '@/ft/core/loginNotice';
import { readAccount } from '@/ft/core/pluginAccountStore';
import { markBoot, markStage } from '@/ft/core/perfBaseline';
import { pushCookieToPlugin } from '@/ft/extensions/kugouLite';
import { readCookie } from '@/ft/extensions/kugouLite/api';
import { navigateTo, ROUTE_PATH } from '@/ft/router';
import Toast from '@/ft/utils/toast';
import { t } from '@/i18n';

import { assembleContainer } from '../container';

import { syncCustomNotificationButtons } from './customNotificationButtons';
import { activateDeepLinkHandling, captureDeepLinks } from './deepLinkHandler';
import { installErrorHandlers } from './errorHandlers';
import {
    subscribeFloatingLyricRequests,
    syncFloatingLyricLabels,
} from './floatingLyricHandlers';
import { restoreLocale } from './locale';
import { activateTheme } from './theme';

import type { PlayerErrorCode } from '@/core/player';
import type { PlainKey } from '@/i18n';

/** 需要向用户 toast 的播放错误码 → 文案 key；未列入的 code 不弹（内部 / 非用户可感知） */
const PLAYBACK_ERROR_TOAST: Partial<Record<PlayerErrorCode, PlainKey>> = {
    invalidItem: 'feedback.playback.invalidItem',
    // 拉源失败：点歌时不会再自动跳走，必须给出「停在这里」的提示，否则点了没声像没反应
    sourceUnavailable: 'feedback.playback.sourceUnavailable',
};

/** 启动首步：由 index.js 调；同步装配 + 异步启动，不 await 于渲染 */
export async function bootstrap(): Promise<void> {
    // 基线第一件事：钉住「JS 已可运行」的时刻，后面首页挂载才有时差可算
    markBoot();
    assembleContainer();
    markStage('app.assemble');
    // 紧跟装配：errorLog 此时才存在。更早的模块求值期异常本就不是 JS 处理器能接住的
    installErrorHandlers();
    // 首个 await 前同步恢复主题并建立订阅，避免首屏先画默认主题；文件对账由内部后台启动
    activateTheme();
    captureDeepLinks();
    // 定时关闭：只注册内存订阅（不依赖 player.setup），故紧跟装配——
    // 首个 await 后用户已可能触发定时，此时订阅必须已建立，否则等待态无人收口
    sleepTimer.setup();
    try {
        // 语言排在最前：后续步骤的 toast 与首屏文案都按用户所选语言呈现
        restoreLocale();
    } catch {
        // 存储异常不拖垮启动：保持默认语言
    }
    // 后台连续取源失败计数：用来区分「这首歌没源」与「系统把后台网络/定时器掐了」。
    // 后者是电池优化/后台联网限制的典型形态（前台同一首秒开），值得回前台后弹一次直达闸门。
    let bgResolveFailStreak = 0;
    let batteryGatePending = false;
    markStage('app.syncBoot');
    AppState.addEventListener('change', next => {
        if (next !== 'active' || !batteryGatePending) {
            return;
        }
        batteryGatePending = false;
        void openGate('battery', 'resolveFail');
    });

    // 播放失败按需弹提示（并非所有错误码都提示用户）；app 生命周期常驻订阅
    let lastSkipToastAt = 0;
    /** 取源失败 Toast 的最后一次时间：同一首在兜底链上会连报多次，按窗口合并 */
    let lastSourceToastAt = 0;
    player.subscribeError(error => {
        if (error.code === 'cellularBlocked') {
            // 流量拦截：不能只弹一句「已关闭移动网络播放」，用户不知道开关在哪。
            // 弹闸门说明 + 一键直跳「基础设置 → 网络 → 使用移动网络播放」并定位高亮那一行。
            // 每次被流量拦都值得提示（不同队列/不同时机都会撞上），不做 24h 屏避
            void openGate('cellular', 'playbackBlocked', {
                respectFrequency: false,
            });
            return;
        }
        if (error.code === 'sourceUnavailable') {
            // 后台失败不弹：用户看不到，回来时也已跳过了；只累计，交回前台做闸门判断
            if (AppState.currentState !== 'active') {
                bgResolveFailStreak += 1;
                sessionLog.record(
                    'player',
                    `后台取源失败累计=${String(bgResolveFailStreak)} · ${
                        error.item.title
                    }`,
                );
                if (bgResolveFailStreak >= 2) {
                    batteryGatePending = true;
                }
                return;
            }
            bgResolveFailStreak = 0;
            // 文案必须跟着真实去向走：自动跳过 ≠ 停在这里
            const autoSkipped = error.willAutoSkip === true;
            const key = autoSkipped
                ? 'feedback.playback.sourceSkipped'
                : 'feedback.playback.sourceUnavailable';
            /*
             * 同一首歌在兜底链上会失败好几次（QQ 无能力 → 酷狗搜不到 → 网易云没版权），
             * 每次失败以前都弹一条，用户一口气看到 2~3 条「取不到音源」。
             * 现在按时间窗合并：窗口内只弹第一条，后续静默（播放条上的「!」仍会更新，
             * 用户想看明细随时能点进去）。
             */
            const now0 = Date.now();
            if (now0 - lastSourceToastAt < 25_000) {
                return;
            }
            lastSourceToastAt = now0;
            // 连续坏源会每首弹一次（后台连跳 5 首就是 5 条），自动跳过档 10s 内只提示一次
            if (autoSkipped) {
                const now = Date.now();
                if (now - lastSkipToastAt < 10_000) {
                    return;
                }
                lastSkipToastAt = now;
            }
            // 失败归属（网络 / 源站 / 插件 / 应用）来自最近一条诊断 span：
            // 用户不需要看懂错误码，但需要知道「该怪谁、要不要重试」
            const lastFailure = diagnostics.summary().recent[0];
            const hintOwner = lastFailure?.owner;
            // 播放条也要知道这次没播出来：错误只弹一次 Toast，用户切到别的页就再也看不到
            setPlaybackIssue({
                title: error.item.title ?? '',
                owner: hintOwner,
            });
            // 版权受限与「没登录」都记在 source 名下，但用户能做的事完全不同：
            // 版权只能换源 / 换歌，登录失败还能点一次账号修复，故按错误码再细分一次
            /*
             * 需要登录这一类提示不再走 Toast：真机上它和启动校验、每次点歌各弹一次，
             * 一天里同一句话能出现七八次。改成统一登录弹窗（当天最多一次，带「今日不再提醒」），
             * 其余失败原因照旧走 Toast。
             */
            if (lastFailure?.errorCode === 'AUTH_REQUIRED') {
                /*
                 * 「需要登录」也要先看本地有没有凭据：有凭据说明用户已经登录过，
                 * 这时回 401 多半是插件变量没推到位 / 平台风控，再弹「去登录」
                 * 只会让用户觉得系统不认识自己的登录态。这类交给运行日志记录即可。
                 */
                const failingPlatform = String(error.item?.platform ?? '');
                if (
                    failingPlatform &&
                    readAccount(failingPlatform)
                ) {
                    sessionLog.record(
                        'player',
                        `需要登录但本地已有凭据 · ${failingPlatform} · ${error.item?.title ?? ''}`,
                    );
                    return;
                }
                const shown = showLoginNoticeOnce({
                    title: t('login.notice.title'),
                    body: t('login.notice.body'),
                    goText: t('login.notice.go'),
                    snoozeText: t('login.notice.snooze'),
                    onGo: () =>
                        navigateTo(ROUTE_PATH.KUGOU_ACCOUNT as never),
                });
                if (shown) {
                    return;
                }
            }
            /*
             * 再往下细分一次：同样是「版权受限」，用户能做的事并不一样——
             * 没收录就得换歌；有这歌但要会员/无版权，换源也没用；地区限制有时换音质能绕。
             * 依据是插件失败时写进诊断 detail 的原文（`explainNoSource` 拼的那句）。
             * 只在最近 3 分钟内找，太久以前的原因不该拿来解释这次失败。
             */
            const recentFailText = diagnostics
                .getRecentFailures(6)
                .filter(
                    s =>
                        s.stage === 'plugin.getMediaSource' &&
                        Date.now() - s.at < 3 * 60 * 1000,
                )
                .map(s => s.detail ?? '')
                .join(' | ');
            const detailedHint = /会员|vip|付费/i.test(recentFailText)
                ? 'feedback.playback.hint.vipOnly'
                : /未收录|没搜到|都没找到|没找到/i.test(recentFailText)
                  ? 'feedback.playback.hint.notFound'
                  : /地区|region/i.test(recentFailText)
                    ? 'feedback.playback.hint.region'
                    : null;
            const codeHint =
                detailedHint ??
                (lastFailure?.errorCode === 'COPYRIGHT'
                    ? 'feedback.playback.hint.copyright'
                    : null);
            const hint = codeHint
                ? t(codeHint as never)
                : hintOwner
                  ? t(`feedback.playback.hint.${hintOwner}` as never)
                  : '';
            const base = t(key);
            const message = hint ? `${base}（${hint}）` : base;
            Toast.warn(
                autoSkipped ? message : message,
                // 停在本曲时必须给一条出路：否则用户只知道「失败了」，还得自己再点一次
                autoSkipped
                    ? undefined
                    : {
                          type: 'warn',
                          actionText: t('common.retry'),
                          onActionClick: () => {
                              void player.play(error.item);
                          },
                      },
            );
            return;
        }
        const messageKey = PLAYBACK_ERROR_TOAST[error.code];
        if (messageKey) {
            Toast.warn(t(messageKey));
        }
    });
    player.subscribePlaybackStarted(item => {
        history.add(item);
        // 真出声了：上一次「没播出来」的提示就失效了，别让它一直挂在播放条上
        setPlaybackIssue(null);
    });

    try {
        // 歌单启动迁移：读 legacy LocalSheet.* → 写干净 Playlist.*（setup 恒 resolve、独立于插件/播放器）
        await playlist.setup();
    } catch {
        // 隔离意外异常，不拖垮后续启动步骤
    }
    try {
        await pluginManager.setup();
    } catch {
        // setup 失败不挡启动：列表为空，用户可重试；下轮启动再对账
    }
    // 插件变量（Cookie/token）存在 meta 里，重装/升级会丢；每次启动无条件补推一次，
    // 否则会出现「App 显示已登录、插件却取源/评论 51002」的割裂状态。
    try {
        if (readCookie()?.token) {
            pushCookieToPlugin();
        }
    } catch {
        // 忽略：没装扩展包或模块未就绪
    }
    try {
        // 插件就绪后启动 player；会话恢复的自动续播依赖插件解析音源
        await player.setup();
    } catch {
        // player setup 失败不阻塞启动；会话恢复失败时保持空播放态
    }
    activateDeepLinkHandling();
    try {
        // 音效：EQ 需引擎 audioSessionId 就绪（player.setup 内建），故放其后；探测可用性 + 重放持久 EQ 配置
        await audioEffect.setup();
    } catch {
        // 无 EQ / 原生缺失：可用性保持 false，入口自动隐藏
    }
    // 歌词管理器：订阅切歌 / 进度；放 player.setup 后，好让 subscribeCurrentMusic 回放到已恢复的当前歌
    lyric.setup();
    try {
        // 桌面歌词：放最后，让当前歌 / 歌词内容订阅回放到已恢复态；Android-only，内部按平台守卫
        // 文案先于 setup 推入：浮层是原生视图，自己不认识任何用户可见文案
        syncFloatingLyricLabels();
        floatingLyric.setup();
        // 订阅 core 的 UI 请求事件（设置键打开面板 / 无权限引导授权 / 回正在播放页）；随进程存活
        subscribeFloatingLyricRequests();
    } catch (e) {
        // 启动失败（如 Android 缺原生模块）：dev 下抛出暴露配置错误，生产静默不拖垮启动
        if (__DEV__) {
            throw e;
        }
    }
    // 车机与蓝牙：歌词放在歌词管理器之后（切歌时要晚于它清掉旧内容）；浏览树放在会话恢复之后，
    // 首份快照即是恢复后的队列。均 Android-only，内部按平台守卫；两者互不牵连
    for (const start of [
        () => sessionLyric.setup(),
        () => mediaLibrary.setup(),
    ]) {
        try {
            start();
        } catch (e) {
            // 启动失败（如 Android 缺原生模块）：dev 下抛出暴露配置错误，生产静默不拖垮启动
            if (__DEV__) {
                throw e;
            }
        }
    }
    // 会话运行日志：播放 / 队列 / 收藏 / 设置变化都记进来，退到后台即清空
    try {
        sessionLog.setup({ player, playlist, config });
    } catch {
        // 日志失败不能挡启动
    }
    // 通知栏自定义按钮（收藏 / 桌面歌词）：放桌面歌词之后，好让歌词按钮态读到已恢复的配置
    syncCustomNotificationButtons();
    // 桌面小部件歌词卡：订阅歌词内容（放 lyric.setup 之后，订阅即回放当前句）；Android-only，内部按平台守卫
    appWidget.setup();
    /*
     * 下载初始化：引擎 + 扫盘清上次进程残留的 `.part`。
     * 扫盘是纯 I/O，做在启动关键路径上会直接顶掉首帧；反正用户不可能在首页第一帧就点下载，
     * 于是推到首帧之后（1.2s 定时器；没有用 InteractionManager，RN 新版已不导出它）。
     * 失败照旧不挡启动。
     */
    setTimeout(() => {
        void download.setup().catch(() => undefined);
    }, 1200);

    // 插件自动更新：开关开且距上次满一天才跑，全程静默；不 await，纯后台（内部恒 resolve）
    pluginManager.autoUpdate();
}
