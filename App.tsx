/**
 * FreeTune-Player 1.0.4.0 应用根
 *
 * 骨架（引擎）：开源上游 v1.0.0（播放器 / 插件加载与运行 / 歌单存储 / 配置 / 歌词 / 下载）
 * 表层（界面）：FreeTune 自己的暖阳设计 —— 全部位于 src/ft/**
 *
 * 这层只做编排：引擎装配（上游 index.js 已幂等兜底一次）完成后接线业务层，
 * 再挂 Provider 树 + 导航 + 宿主；业务实现都在入口与 src/ft 内。
 */
import { useEffect, type ReactNode } from 'react';

import { bootstrapFreeTune } from '@/ft/app/bootstrap';
import Root from '@/ft/app/entry';

/**
 * 业务层接线：上游 `@/app/bootstrap` 已完成引擎装配（assembleContainer / 插件 / 播放器 / 主题恢复），
 * 这里只在其后接业务层；幂等，重复调用直接返回。
 */
function BootstrapGuard({ children }: { children: ReactNode }) {
    useEffect(() => {
        void bootstrapFreeTune().catch(() => {
            // 业务启动失败由错误处理链路接管；此处不阻断首屏
        });
    }, []);

    return <>{children}</>;
}

function App() {
    return (
        <BootstrapGuard>
            <Root />
        </BootstrapGuard>
    );
}

export default App;
