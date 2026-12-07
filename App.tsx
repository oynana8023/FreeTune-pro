/**
 * FreeTune-Player 1.0.4.0 应用根
 *
 * 骨架（引擎）：开源上游 v1.0.0（播放器 / 插件加载与运行 / 歌单存储 / 配置 / 歌词 / 下载）
 * 表层（界面）：FreeTune 自己的暖阳设计 —— 全部位于 src/ft/**
 *
 * 这层只做编排：Provider 树 + 导航 + 宿主，业务实现都在入口与 src/ft 内。
 */
import { BootstrapGuard } from '@/ft/app/BootstrapGuard';
import Root from '@/ft/app/entry';

function App() {
    return (
        <BootstrapGuard>
            <Root />
        </BootstrapGuard>
    );
}

export default App;
