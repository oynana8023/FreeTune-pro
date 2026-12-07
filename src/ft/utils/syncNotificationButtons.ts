/**
 * 通知栏五键（收藏 / 上一首 / 播放暂停 / 下一首 / 歌词）的 JS 侧装配
 *
 * 上游原生已实现按钮容器（CustomNotificationButtons.kt + FreeTuneNotificationProvider.kt），
 * 这里只负责：按当前状态组装按钮表下发 + 处理点击。
 *
 * 语义（这是我们的设计，与上游不同）：
 *  - 上游「歌词」键 = 切桌面歌词卡；
 *  - FreeTune「歌词」键 = 开关**桌面悬浮歌词**（即状态栏悬浮歌词开关），
 *    图标随开关状态在「细线歌词」与「高亮歌词」之间切换。
 *    真正的开关动作注入 DesktopLyricBridge.enable()/disable()。
 */
import { player } from '@/core/player';
import { playlist } from '@/core/playlist';
import { CustomNotificationButtonId } from '@/native/audioEngine';

import type { CustomNotificationButtons } from '@/native/audioEngine';

/** 桌面悬浮歌词控制器：由表层接线时注入（读取开关态 + 执行开关） */
interface IDesktopLyricControl {
    isEnabled: () => boolean;
    setEnabled: (enabled: boolean) => Promise<unknown> | unknown;
}

let desktopLyricControl: IDesktopLyricControl | null = null;

/** 注册桌面悬浮歌词控制器；应在应用启动装配阶段调用，晚于方舟/播放器初始化 */
export function registerDesktopLyricControl(control: IDesktopLyricControl): void {
    desktopLyricControl = control;
}

function buildButtons(): CustomNotificationButtons {
    const current = player.getCurrentMusic();
    const lyricOn = desktopLyricControl?.isEnabled() ?? false;
    const buttons: CustomNotificationButtons = {
        // 图标语义由原生定死：off=细线歌词、on=高亮歌词
        lyric: {
            state: lyricOn ? 'on' : 'off',
            title: lyricOn ? '关闭桌面歌词' : '开启桌面歌词',
        },
    };
    if (current) {
        const favorited = playlist.isFavorite(current);
        buttons.favorite = {
            state: favorited ? 'on' : 'off',
            title: favorited ? '取消收藏' : '收藏',
        };
    }
    return buttons;
}

function publish(): void {
    player.setCustomNotificationButtons(buildButtons());
}

function handleButton(button: CustomNotificationButtonId): void {
    if (button === CustomNotificationButtonId.Favorite) {
        const current = player.getCurrentMusic();
        if (!current) return;
        // 失败不重试：按钮表会在下次状态变化时回到真实值
        playlist.toggleFavorite(current).catch(() => {});
        return;
    }
    if (button === CustomNotificationButtonId.Lyric) {
        const control = desktopLyricControl;
        if (!control) return;
        const next = !control.isEnabled();
        Promise.resolve(control.setEnabled(next))
            .catch(() => {})
            .finally(() => publish());
        // 先乐观刷新图标，避免等异步回包时按钮不动
        publish();
    }
}

/** 开关状态被别处（设置页/桌面歌词卡）改动后，用它让按钮图标跟上 */
export function refreshNotificationButtons(): void {
    publish();
}

/** 启动时下发一次并订阅全部数据源（随进程存活，不退订） */
export function syncNotificationButtons(): void {
    publish();
    player.subscribeCurrentMusic(publish);
    playlist.subscribeFavoriteChange(publish);
    player.subscribeCustomNotificationButton(handleButton);
}
