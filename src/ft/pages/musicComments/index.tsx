/**
 * 评论页（独立路由）
 *
 * 与面板版同一套数据 hook（`useComments`：插件 `getMusicComments` 分页 + 同曲校验），
 * 区别在形态——独立页有真 AppBar、可被深链/侧栏打开，宽屏下也能正确限宽居中。
 * 面板版继续保留：从歌曲操作面板点「查看评论」时仍然是轻量的浮层，不打断当前页。
 */
import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import FastImage from '@ft/base/fastImage';
import ListEmpty from '@ft/base/listEmpty';
import ListFooter from '@ft/base/listFooter';
import StatusBar from '@ft/base/statusBar';
import ThemeText from '@ft/base/themeText';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import MusicBar from '@ft/components/musicBar';
import { useI18N } from '@ft/i18n';
import { useParams } from '@ft/router';
import { ImgAsset } from '@ft/tokens/assetsConst';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import globalStyle from '@ft/tokens/globalStyle';
import { MAX_CONTENT_WIDTH, MUSIC_BAR_RESERVE } from '@ft/tokens/uiTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { FlashList } from '@shopify/flash-list';
import { getDefaultStore, useAtomValue } from 'jotai';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import PluginManager from '@/compat/pluginManager';
import { useCurrentMusic } from '@/compat/trackPlayer';

import Comment from './comment';
import useComments, {
    commentSourceAtom,
    commentsErrorAtom,
} from './useComments';

export default function MusicCommentsPage() {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const params = useParams<'music-comments'>();
    const currentMusic = useCurrentMusic();

    /** 路由参数优先，缺省退到当前播放曲，保证从播放页直接进也有内容 */
    const musicItem = params?.musicItem ?? currentMusic;

    // hook 不允许条件调用，没歌时给个空对象占位；请求侧对无 id 的曲目会直接返回
    const errorMessage = useAtomValue(commentsErrorAtom);
    const source = useAtomValue(commentSourceAtom);
    const [state, comments, loadMore, reload] = useComments(
        musicItem ?? ({ id: '', platform: '' } as IMusic.IMusicItem),
    );

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{t('common.comment')}</AppBar>
            <View style={styles.wrapper}>
                <View style={styles.head}>
                    <FastImage
                        style={styles.artwork}
                        source={musicItem?.artwork}
                        placeholderSource={ImgAsset.albumDefault}
                    />
                    <View style={styles.headText}>
                        <ThemeText
                            numberOfLines={1}
                            style={[styles.title, { color: palette.text }]}
                        >
                            {musicItem?.title ?? t('lyricEditor.noSong')}
                        </ThemeText>
                        <ThemeText
                            numberOfLines={1}
                            style={[
                                styles.artist,
                                { color: palette.textSecondary },
                            ]}
                        >
                            {comments.length
                                ? `${t('musicComment.hot')} · ${t(
                                      'musicComment.count',
                                      { count: comments.length },
                                  )}`
                                : musicItem?.artist ?? ''}
                        </ThemeText>
                    </View>
                </View>
                <CommentSourceBar
                    palette={palette}
                    current={source}
                    onChange={platform => {
                        getDefaultStore().set(commentSourceAtom, platform);
                        reload();
                    }}
                />
                <FlashList
                    drawDistance={800}
                    data={comments}
                    keyExtractor={(item, index) =>
                        `${item.nickName ?? 'c'}-${index}`
                    }
                    renderItem={({ item }) => <Comment comment={item} />}
                    ListEmptyComponent={
                        <View style={styles.errorBox}>
                            {errorMessage ? (
                                <ThemeText
                                    style={[
                                        styles.errorText,
                                        { color: palette.textSecondary },
                                    ]}
                                >
                                    {`评论没取到：${errorMessage}`}
                                </ThemeText>
                            ) : null}
                            <ListEmpty state={state} onRetry={loadMore} />
                        </View>
                    }
                    ListFooterComponent={
                        comments.length ? (
                            <ListFooter state={state} onRetry={loadMore} />
                        ) : null
                    }
                    contentContainerStyle={styles.listContent}
                    onEndReachedThreshold={0.1}
                    onEndReached={() => {
                        if (
                            state === RequestStateCode.IDLE ||
                            state === RequestStateCode.PARTLY_DONE
                        ) {
                            loadMore();
                        }
                    }}
                />
            </View>
            <MusicBar />
        </VerticalSafeAreaView>
    );
}

const SOURCE_LABEL: Record<string, string> = {
    '': '跟随本曲',
    netease: '网易云',
    'kugou-lite': '酷狗',
};

function CommentSourceBar(props: {
    palette: ReturnType<typeof useConceptPalette>;
    current: string;
    onChange: (platform: string) => void;
}) {
    const platforms = PluginManager.getSortedPlugins()
        .filter(p => p.enabled && p.supportedMethods?.has?.('getMusicComments'))
        .map(p => p.platform);
    const options = ['', ...platforms];
    if (options.length < 3) return null;
    return (
        <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.sourceScroll}
            contentContainerStyle={styles.sourceBar}
        >
            {options.map(platform => {
                const active = platform === props.current;
                return (
                    <Pressable
                        hitSlop={8}
                        key={platform || 'auto'}
                        onPress={() => props.onChange(platform)}
                        style={[
                            styles.sourceChip,
                            {
                                borderColor: active
                                    ? props.palette.accent
                                    : props.palette.divider,
                                backgroundColor: active
                                    ? props.palette.accent
                                    : 'transparent',
                            },
                        ]}
                    >
                        <ThemeText
                            style={[
                                styles.sourceChipText,
                                {
                                    color: active
                                        ? props.palette.onAccent
                                        : props.palette.textSecondary,
                                },
                            ]}
                        >
                            {SOURCE_LABEL[platform] ?? platform}
                        </ThemeText>
                    </Pressable>
                );
            })}
        </ScrollView>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            flex: 1,
            width: '100%',
            maxWidth: MAX_CONTENT_WIDTH,
            alignSelf: 'center',
        },
        head: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: rpx(16),
            paddingHorizontal: rpx(24),
            paddingBottom: rpx(16),
        },
        listContent: {
            // 给底部播放条留出空间：否则最后一条评论会永远压在胶囊下面
            paddingBottom: rpx(MUSIC_BAR_RESERVE),
        },
        artwork: {
            width: rpx(88),
            height: rpx(88),
            borderRadius: rpx(12),
        },
        headText: {
            flex: 1,
            gap: rpx(8),
        },
        title: {
            fontSize: rpx(28),
        },
        artist: {
            fontSize: rpx(22),
        },
        sourceScroll: {
            flexGrow: 0,
            flexShrink: 0,
            height: rpx(64),
            marginBottom: rpx(8),
        },
        sourceBar: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: rpx(12),
            paddingHorizontal: rpx(24),
        },
        sourceChip: {
            height: rpx(48),
            justifyContent: 'center',
            paddingHorizontal: rpx(20),
            borderRadius: rpx(999),
            borderWidth: StyleSheet.hairlineWidth,
        },
        sourceChipText: {
            fontSize: rpx(22),
        },
        errorBox: {
            paddingHorizontal: rpx(24),
            paddingTop: rpx(48),
            gap: rpx(16),
        },
        errorText: {
            fontSize: rpx(24),
            lineHeight: rpx(36),
            textAlign: 'center',
        },
    }),
);
