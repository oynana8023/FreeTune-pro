/**
 * 空列表 / 出错态的「归因」
 *
 * 同一个「出错啦…」，可能是网络断了、可能是源站没这个榜、也可能是插件没返回。
 * 直接让用户猜「点重试」是在把责任推回去；这里按诊断里的最近失败记录判个主因，
 * 文案就能说清「错在哪、该找谁」。
 *
 * 判据只看最近 90 秒：太久以前的失败与眼前这个空列表无关。
 */
import { diagnostics } from '@/core/diagnostics';

export type EmptyOwner = 'network' | 'source' | 'plugin' | 'app';

const WINDOW_MS = 90 * 1000;

/**
 * 最近失败里占比最高的归属。
 * 没有失败记录（例如真的空数据）返回 undefined —— 由 UI 用「这家源没有内容」这类中性文案。
 */
export function inferEmptyOwner(): EmptyOwner | undefined {
    let spans: ReturnType<typeof diagnostics.getRecentSpans>;
    try {
        spans = diagnostics.getRecentSpans(120);
    } catch {
        return undefined;
    }
    const now = Date.now();
    const count: Record<EmptyOwner, number> = {
        network: 0,
        source: 0,
        plugin: 0,
        app: 0,
    };
    let total = 0;
    for (const span of spans) {
        if (!span || span.status !== 'fail') continue;
        if (now - span.at > WINDOW_MS) continue;
        count[span.owner] += 1;
        total += 1;
    }
    if (!total) return undefined;
    const order: EmptyOwner[] = ['network', 'plugin', 'source', 'app'];
    let best: EmptyOwner | undefined;
    for (const owner of order) {
        if (!best || count[owner] > count[best]) {
            best = owner;
        }
    }
    return best;
}
