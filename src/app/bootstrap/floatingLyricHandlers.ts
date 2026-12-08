/**
 * 桥接桌面歌词 core 与 UI / i18n：core 不 import 二者，故由 app 层在此代劳
 * 一是把 core 的 UI 请求事件接到面板 / 权限引导 / 导航，二是把浮层文案随语言推给 core
 * 启动订阅一次、随进程存活（不退订）
 */
import { AppState, ToastAndroid } from 'react-native';

import { closeBlockingOverlays, showToast } from '@/components/overlay';
import { floatingLyric } from '@/core/floatingLyric';
import { showPanel } from '@/ft/components/panels/usePanel';
import { localeAtom, t } from '@/i18n';
import { os } from '@/infra/device';
import { navigationRef } from '@/infra/navigation';
import systemGates from '@/infra/systemGates';
import { atomStore } from '@/utils/atomStore';
import { showConfirmDialog } from '@/widgets/overlays/ConfirmDialog';

/** 组装当前语言下的浮层文案（原生零文案，全部由此下发） */
function buildLabels(): Parameters<typeof floatingLyric.setLabels>[0] {
    return {
        openApp: t('floatingLyricOverlay.a11y.openApp'),
        close: t('floatingLyricOverlay.a11y.close'),
        lock: t('floatingLyricOverlay.a11y.lock'),
        settings: t('floatingLyricOverlay.a11y.settings'),
        play: t('floatingLyricOverlay.a11y.play'),
        pause: t('floatingLyricOverlay.a11y.pause'),
        previous: t('floatingLyricOverlay.a11y.previous'),
        next: t('floatingLyricOverlay.a11y.next'),
        textColor: t('floatingLyricOverlay.textColor'),
        fontSize: t('floatingLyricOverlay.fontSize'),
        fontSmaller: t('floatingLyricOverlay.a11y.fontSmaller'),
        fontLarger: t('floatingLyricOverlay.a11y.fontLarger'),
        lockedHint: t('floatingLyricOverlay.lockedHint'),
    };
}

/** 推一次浮层文案并订阅语言变化；须在 floatingLyric.setup 之前调用 */
export function syncFloatingLyricLabels(): void {
    floatingLyric.setLabels(buildLabels());
    atomStore.sub(localeAtom, () => {
        floatingLyric.setLabels(buildLabels());
    });
}

/**
 * 引导用户去系统设置授予悬浮窗权限：说明 Dialog → 跳系统页（跳转失败给 toast）
 * app 在后台时（通知栏点歌词按钮触发）没有可见的地方承载对话框，改为「toast 提示 + 直接跳系统页」：
 * 点击通知 action 属用户交互，允许从后台启动 Activity；授权后返回即回到本应用，不留死胡同
 */
async function guideOverlayPermission(): Promise<void> {
    if (os === 'android' && AppState.currentState !== 'active') {
        ToastAndroid.show(
            t('floatingLyricPermissionDialog.backgroundHint'),
            ToastAndroid.LONG,
        );
        try {
            await systemGates.openOverlaySettings();
        } catch {
            // 系统页打不开（极少数 ROM）：toast 已经是能做到的最强提示，不再追加错误弹窗
        }
        return;
    }
    const ok = await showConfirmDialog({
        title: t('floatingLyricPermissionDialog.title'),
        message: t('floatingLyricPermissionDialog.message'),
        confirmText: t('floatingLyricPermissionDialog.confirm'),
    });
    if (ok) {
        try {
            await systemGates.openOverlaySettings();
        } catch {
            showToast(t('floatingLyricPermissionDialog.openSettingsFailed'), {
                type: 'error',
            });
        }
    }
}

/** 启动时订阅 core 的 UI 请求事件（随进程存活，不退订） */
export function subscribeFloatingLyricRequests(): void {
    floatingLyric.subscribeSettingsRequest(() => {
        // 原生齿轮事件统一指向 ft 的悬浮歌词设置面板（遗留那套已删除）：
        // 同一批 config key 只保留一套 UI，避免「同一个功能两种界面」
        closeBlockingOverlays();
        showPanel('DesktopLyricStyle');
    });
    floatingLyric.subscribePermissionRequest(() => {
        guideOverlayPermission().catch(() => {});
    });
    floatingLyric.subscribeOpenAppRequest(() => {
        // 导航树未就绪（冷启动途中）就跳过，用户落在启动后的默认页
        if (navigationRef.isReady()) {
            // 栈顶已是正在播放页时 navigate 复用原 key、导航不会清场，外部入口自己清
            closeBlockingOverlays();
            navigationRef.navigate("music-detail");
        }
    });
}
