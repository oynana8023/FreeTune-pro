/**
 * FreeTune 图像组件 → 上游 expo-image 适配
 *
 * 旧实现基于 react-native-fast-image，对外只需支持：
 *   source: string | { uri } | require(...)，placeholderSource，defaultSource，style
 * expo-image 用 contentFit 而非 resizeMode，这里统一收敛，调用方无需改。
 */
import { Image as ExpoImage, type ImageSource } from 'expo-image';
import React, { useEffect, useState } from 'react';

import type { ImageRequireSource, ImageStyle, StyleProp } from 'react-native';

/** 旧 fast-image 的静态缓存清理 → expo-image 同名能力 */
export const clearDiskCache = () => ExpoImage.clearDiskCache();

type SourceLike = string | ImageSource | ImageRequireSource | null | undefined;

interface IFastImageProps {
    style?: StyleProp<ImageStyle>;
    defaultSource?: ImageRequireSource;
    placeholderSource?: ImageRequireSource;
    source?: SourceLike;
    /** 旧 fast-image 的 resizeMode 语义，默认 cover */
    resizeMode?: 'cover' | 'contain' | 'stretch' | 'center';
    onError?: () => void;
    /** 首帧解析完成（含命中缓存）；用于打「详情页到首图」的耗时点 */
    onLoad?: () => void;
}

function toExpoSource(src: SourceLike): ImageSource | undefined {
    if (src === null || src === undefined) return undefined;
    if (typeof src === 'string') {
        return src.length > 0 ? { uri: src } : undefined;
    }
    if (typeof src === 'number') return src as unknown as ImageSource;
    return src as ImageSource;
}

export default function FastImage(props: IFastImageProps) {
    const { style, placeholderSource, defaultSource, source, resizeMode, onError, onLoad } = props ?? {};
    const [isError, setIsError] = useState(false);

    const fallback = toExpoSource(placeholderSource ?? defaultSource);

    useEffect(() => {
        setIsError(false);
    }, [source]);

    const primary = toExpoSource(source);
    const finalSource = isError ? fallback : primary ?? fallback;

    return (
        <ExpoImage
            style={style}
            source={finalSource}
            contentFit={
                resizeMode === 'stretch' ? 'fill' : resizeMode === 'center' ? 'none' : resizeMode ?? 'cover'
            }
            transition={120}
            onLoad={onLoad}
            onError={() => {
                setIsError(true);
                onError?.();
            }}
        />
    );
}
