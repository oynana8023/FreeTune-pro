/**
 * FreeTune 1.0.4.0 兼容层统一出口
 *
 * 表层代码从 `@/compat` 引入即可，旧路径 `@/core/trackPlayer` 等在迁移期由
 * tsconfig / babel alias 重指向到这里，搬完后一次性替换 import。
 */
export { default as TrackPlayer, PlaybackStateCompat } from './trackPlayer';
export { default as pluginManager } from './pluginManager';
export { default as musicSheet } from './musicSheet';
export { default as appConfig } from './appConfig';
