/**
 * 当前播放的「有效封面」
 *
 * 跨源兜底时，出声的其实是另一家的同一首歌，而队列里那条 item 仍属于原平台。
 * 原平台封面可能已经挂了（真机 QQ 新碟封面整片 404），此时应该用实际出链那家的封面顶上，
 * 而不是留一张灰占位图。
 *
 * 播放页头部、圆形封面、背景模糊、底部播放条统一走这个 hook，
 * 避免「头部换了新封面、底部还是旧图」这种割裂。
 */
import { useCurrentMusic, useSourceOrigin } from "@/compat/trackPlayer";

export default function useEffectiveArtwork(): string | undefined {
    const musicItem = useCurrentMusic();
    const origin = useSourceOrigin();

    // 只有真的换过源才用兜底封面：没换源时 origin.artwork 是空的，不影响原逻辑
    if (origin?.swapped && origin.artwork) {
        return origin.artwork;
    }
    return typeof musicItem?.artwork === "string" && musicItem.artwork.length
        ? musicItem.artwork
        : undefined;
}
