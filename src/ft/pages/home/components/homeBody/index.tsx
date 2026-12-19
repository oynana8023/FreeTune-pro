import Text from '@ft/base/appText';
import InstallPluginCta from '@ft/base/installPluginCta';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { homeRefreshAtom } from '@ft/pages/home/refreshAtom';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import { withTimeout } from '@ft/utils/asyncUtils';
import {
    getDiscoverCacheKey,
    getMemoryCache,
    writeDiscoverCache,
    useDiscoverDataVersion,
} from '@ft/utils/discoverPrefetch';
import { trace } from '@ft/utils/log';
import { CACHE_TTL, isFresh, readEnvelope } from '@ft/utils/queryCache';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { normalizeSheetTags } from '@ft/utils/sheetTags';
import { useAtomValue } from 'jotai';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    RefreshControl,
    StyleSheet,
    TouchableOpacity,
    View,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';

import PluginManager, { useSortedPlugins } from '@/compat/pluginManager';

import AlbumSection from './albumSection';
import { CardRail, SheetCard } from './cardRail';
import EntriesSection, { HomeEntry } from './entriesSection';
import FeaturedSection from './featuredSection';
import ForYouSection from './forYouSection';
import SectionHeader from './sectionHeader';
import SectionSkeleton from './sectionSkeleton';

/** 单个插件请求的超时上限，防止 hang 住导致刷新永不结束 */
const REQ_TIMEOUT = 6000;

/**
 * 下拉转圈的初始板块计数闸门：各板块结束（含失败）回调递减到 0 即停转圈；
 * 板块按能力条件渲染，实际回调数可能与此值不同，另有 12s 总闸门兜底，绝不一直转。
 * 首页仅保留四个数据板块：今日精选、最新专辑、歌单横轨、为你推荐；免费听/排行榜/歌手/MV 为入口卡，不参与计数。
 */
const SECTION_COUNT = 4;

type SectionRefreshProps = {
    /** 递增令牌，变化时强制该板块重新拉数据 */
    refreshToken: number;
    /** 该板块本轮刷新结束（含失败）后回调 */
    onRefreshDone?: () => void;
};

/**
 * 首页主体（发现页）
 *
 * 分层结构（按插件能力动态显隐）：
 * 双大卡「今日精选 ｜ 最新专辑」→ 四入口「免费听 ｜ 排行榜 ｜ 歌手 ｜ MV」→ 歌单横轨 → 为你推荐；
 * 四入口点击进各自二级列表页；问候/天气/语录横幅由 NavBar 渲染在顶栏。
 *
 * 启动：各板块先读上次缓存秒出，再按新鲜度决定是否后台静默刷新，
 * 避免冷启动时全屏等待网络。
 * 下拉刷新：各板块同时强制拉取新数据并覆盖缓存；单板块 6s 超时，12s 总闸门兜底，绝不一直转。
 */
export default function HomeBody() {
    const { t } = useI18N();
    // 首页板块完全由「当前接入的音源」能力决定：源不支持就不显示，没装源就只留装源入口
    const installed = useSortedPlugins();
    const activePlugins = installed.filter(plugin =>
        PluginManager.isEnabled(plugin),
    );
    // 能力事实只看 supportedMethods：methods 是全量包装器，对每个插件恒存在，typeof 永远为 true
    const hasSource = activePlugins.some(plugin =>
        plugin.supportedMethods.has('getMediaSource'),
    );
    const can = (method: string) =>
        activePlugins.some(plugin => plugin.supportedMethods.has(method));
    const showTop = can('getTopLists') && can('getTopListDetail');
    const showSheets =
        can('getRecommendSheetTags') || can('getRecommendPlaylistTags');
    const showAlbum = can('getAlbumInfo') || can('getNewAlbums');
    // 歌手墙：优先歌手榜 getArtistList，无该能力回退 search(type=artist) 关键词池
    const showArtist = can('getArtistList') || can('search');
    // MV 墙：优先全站 MV 流 getMvList；否则需同时具备反查 MV 与取播放链能力
    const showMv =
        can('getMvList') || (can('getMusicMVs') && can('getVideoUrl'));

    // 四入口导航：免费听 / 排行榜 / 歌手 / MV，按音源能力显隐，点击进二级列表页
    const entries: HomeEntry[] = [
        {
            key: 'free',
            title: t('home.freeTitle'),
            icon: 'musical-note' as const,
            route: ROUTE_PATH.FREE_SONGS,
            visible: showTop,
        },
        {
            key: 'rank',
            title: t('sidebar.rank'),
            icon: 'trophy' as const,
            route: ROUTE_PATH.TOP_LIST,
            visible: showTop,
        },
        {
            key: 'artist',
            title: t('home.artistWallTitle'),
            icon: 'user' as const,
            route: ROUTE_PATH.ARTIST_LIST,
            visible: showArtist,
        },
        {
            key: 'mv',
            title: t('home.mvWallTitle'),
            icon: 'motion-play' as const,
            route: ROUTE_PATH.MV_LIST,
            visible: showMv,
        },
    ].filter(entry => entry.visible);
    const breakpoint = useBreakpoint();
    const isWide = breakpoint !== 'compact';
    const palette = useConceptPalette();
    const navigate = useNavigate();

    const [refreshToken, setRefreshToken] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    const refreshingRef = useRef(false);
    const pendingRef = useRef(0);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const clearRefreshTimer = () => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
    };

    // 统一的「结束转圈」出口：清空计数、定时器与状态，避免散落多处不一致
    const stopRefreshing = useCallback(() => {
        clearRefreshTimer();
        pendingRef.current = 0;
        refreshingRef.current = false;
        setRefreshing(false);
    }, []);

    const onSectionDone = useCallback(() => {
        pendingRef.current = Math.max(0, pendingRef.current - 1);
        if (pendingRef.current === 0) {
            stopRefreshing();
        }
    }, [stopRefreshing]);

    const onRefresh = useCallback(() => {
        if (refreshingRef.current) return;
        refreshingRef.current = true;
        pendingRef.current = SECTION_COUNT;
        setRefreshing(true);
        setRefreshToken(token => token + 1);
        // 兜底：单个插件请求已带 6s 超时；这里再留 12s 总闸门，
        // 即便某板块异常未回调，也一定会结束转圈，绝不出现「一直转」。
        clearRefreshTimer();
        timeoutRef.current = setTimeout(stopRefreshing, 12000);
    }, [stopRefreshing]);

    useEffect(() => () => clearRefreshTimer(), []);

    // NavBar 刷新按钮：订阅刷新信号，变化时执行与下拉一致的刷新流程。
    // 首次（值为 0）跳过，避免进入页面就自动刷新一次。
    const refreshSignal = useAtomValue(homeRefreshAtom);
    const lastRefreshSignal = useRef(refreshSignal);
    useEffect(() => {
        if (refreshSignal !== lastRefreshSignal.current) {
            lastRefreshSignal.current = refreshSignal;
            onRefresh();
        }
    }, [refreshSignal, onRefresh]);

    if (!hasSource) {
        return (
            <View style={[styles.flex1, styles.emptyWrap]}>
                <View
                    style={[
                        styles.emptyCard,
                        { backgroundColor: palette.surfaceGlass },
                    ]}
                >
                    <Text style={[styles.emptyTitle, { color: palette.text }]}>
                        {t('home.noSourceTitle')}
                    </Text>
                    <Text
                        style={[
                            styles.emptyDesc,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {t('home.noSourceDesc')}
                    </Text>
                    <TouchableOpacity
                        activeOpacity={0.85}
                        style={[
                            styles.emptyButton,
                            { backgroundColor: palette.accent },
                        ]}
                        onPress={() =>
                            navigate(ROUTE_PATH.SETTING, { type: 'plugin' })
                        }
                    >
                        <Text
                            style={[
                                styles.emptyButtonText,
                                { color: palette.onAccent },
                            ]}
                        >
                            {t('home.installSource')}
                        </Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <ScrollView
            style={styles.flex1}
            showsVerticalScrollIndicator={false}
            refreshControl={
                <RefreshControl
                    refreshing={refreshing}
                    onRefresh={onRefresh}
                    colors={[palette.accent]}
                    tintColor={palette.accent}
                    title={t('home.refreshing')}
                    titleColor={palette.textSecondary}
                    progressViewOffset={rpx(24)}
                />
            }
            contentContainerStyle={styles.scrollContent}
        >
            <View style={[styles.inner, isWide ? styles.innerWide : null]}>
                {/* 双大卡：今日精选 ｜ 最新专辑，并排等宽；单边缺失时另一块占满 */}
                <View style={styles.duoRow}>
                    {showTop ? (
                        <FeaturedSection
                            refreshToken={refreshToken}
                            onRefreshDone={onSectionDone}
                        />
                    ) : null}
                    {showAlbum ? (
                        <AlbumSection
                            refreshToken={refreshToken}
                            onRefreshDone={onSectionDone}
                        />
                    ) : null}
                </View>
                {/* 四入口：免费听 ｜ 排行榜 ｜ 歌手 ｜ MV，点击进二级列表页 */}
                <EntriesSection entries={entries} />
                {/* 歌单横轨 */}
                {showSheets ? (
                    <SheetsSection
                        refreshToken={refreshToken}
                        onRefreshDone={onSectionDone}
                    />
                ) : null}
                {/* 为你推荐：长条列表 + 换一批 */}
                {showTop ? (
                    <ForYouSection
                        refreshToken={refreshToken}
                        onRefreshDone={onSectionDone}
                    />
                ) : null}
            </View>
        </ScrollView>
    );
}

/** 板块一：宝藏歌单 · 为你推荐 */
type SheetsCacheData = {
    sheets: IMusic.IMusicSheetItemBase[];
    hash: string;
};

function SheetsSection({ refreshToken, onRefreshDone }: SectionRefreshProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const navigate = useNavigate();
    const onRefreshDoneRef = useRef(onRefreshDone);
    onRefreshDoneRef.current = onRefreshDone;
    const cacheKey = getDiscoverCacheKey('recommendSheets');
    // 首帧直接读内存快照（启动预热过），无快照再读磁盘——避免初始空白
    const [sheets, setSheets] = useState<IMusic.IMusicSheetItemBase[]>(
        () =>
            getMemoryCache<SheetsCacheData>(cacheKey)?.sheets ??
            readEnvelope<SheetsCacheData>(cacheKey)?.data?.sheets ??
            [],
    );
    const [pluginHash, setPluginHash] = useState<string | undefined>(
        () =>
            getMemoryCache<SheetsCacheData>(cacheKey)?.hash ??
            readEnvelope<SheetsCacheData>(cacheKey)?.data?.hash,
    );
    // 是否已经真正发起过一次请求：区分「还没试」与「试过但没数据」，
    // 避免失败/空结果时永远停在「正在加载…」
    const [attempted, setAttempted] = useState(false);
    const [noPlugin, setNoPlugin] = useState(false);
    // 骨架屏只在「真的在等第一份数据」时出现；命中缓存的板块首帧就有内容，不会闪
    const [loading, setLoading] = useState(sheets.length === 0);
    const dataVersion = useDiscoverDataVersion();

    // 后台刷新落地后自动重读缓存刷新 UI（无论前台请求是否已结束）
    useEffect(() => {
        if (dataVersion > 0) {
            const data =
                getMemoryCache<SheetsCacheData>(cacheKey) ??
                readEnvelope<SheetsCacheData>(cacheKey)?.data;
            if (data?.sheets?.length) {
                setSheets(data.sheets);
                setPluginHash(data.hash);
            }
        }
    }, [dataVersion, cacheKey]);

    useEffect(() => {
        let alive = true;
        const notify = refreshToken > 0;
        const finish = () => {
            if (alive) setLoading(false);
            if (alive && notify) onRefreshDoneRef.current?.();
        };

        const plugins = PluginManager.getSortedPluginsWithAbility(
            'getRecommendSheetsByTag',
        );
        trace('[home] recommendSheet plugins=' + plugins.length);
        if (!plugins.length) {
            if (alive) {
                setNoPlugin(true);
                setAttempted(true);
            }
            finish();
            return () => {
                alive = false;
            };
        }
        setNoPlugin(false);
        setAttempted(true);

        const env = readEnvelope<SheetsCacheData>(cacheKey);

        // 命中缓存先秒出（无论是否强制刷新）
        if (env?.data?.sheets?.length) {
            setSheets(env.data.sheets);
            setPluginHash(env.data.hash);
        }
        // 非强制且缓存新鲜：不再请求
        if (
            refreshToken === 0 &&
            env?.data?.sheets?.length &&
            isFresh(env.ts, CACHE_TTL.DISCOVER)
        ) {
            finish();
            return () => {
                alive = false;
            };
        }

        (async () => {
            /*
             * 推荐歌单必须带「标签对象」调用：旧实现塞空标签，音源侧直接返回空。
             * 这里是「多插件」口径：按插件顺序逐个试，谁先给出非空歌单就用谁；
             * 单个插件内部再按标签逐个试（限流/空分类都不会让整块消失）。
             */
            let sheetsResult: IMusic.IMusicSheetItemBase[] | null = null;
            let resultHash = '';
            for (const plugin of plugins) {
                if (sheetsResult) {
                    break;
                }
                const tags = await PluginManager.callPluginMethod<any>(
                    plugin,
                    ['getRecommendSheetTags', 'getRecommendPlaylistTags'],
                    [],
                    null,
                ).catch(() => null);
                const normalized = normalizeSheetTags(tags);
                const candidates = [
                    ...normalized.pinned,
                    ...normalized.flat,
                    { title: '', id: '' },
                ].filter((tag, index, arr) => {
                    const key = String(tag?.id ?? tag?.title ?? '');
                    return (
                        arr.findIndex(
                            other =>
                                String(other?.id ?? other?.title ?? '') === key,
                        ) === index
                    );
                });

                for (const tag of candidates.slice(0, 4)) {
                    try {
                        const res = await withTimeout(
                            Promise.resolve(
                                PluginManager.callPluginMethod<any>(
                                    plugin,
                                    [
                                        'getRecommendSheetsByTag',
                                        'getRecommendPlaylistsByTag',
                                    ],
                                    [tag, 1],
                                    null,
                                ),
                            ),
                            REQ_TIMEOUT,
                            null,
                        );
                        if (res?.data?.length) {
                            sheetsResult = res.data.slice(0, 8);
                            resultHash = plugin.hash;
                            break;
                        }
                    } catch {
                        // 换下一个标签/插件
                    }
                }
            }

            if (sheetsResult) {
                const data = {
                    sheets: sheetsResult,
                    hash: resultHash,
                } as SheetsCacheData;
                writeDiscoverCache(cacheKey, data);
                if (alive) {
                    setPluginHash(data.hash);
                    setSheets(data.sheets);
                }
            }
            finish();
        })();
        return () => {
            alive = false;
        };
    }, [refreshToken, cacheKey]);

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader
                    title={t('home.treasureTitle')}
                    actionText={t('home.allWithArrow')}
                    onAction={() => navigate(ROUTE_PATH.RECOMMEND_SHEETS)}
                />
            </View>
            {!sheets.length && loading ? (
                <SectionSkeleton count={4} />
            ) : sheets.length ? (
                <CardRail>
                    {sheets.map(sheet => (
                        <SheetCard
                            key={`${sheet.platform}-${sheet.id}`}
                            title={sheet.title ?? t('mine.untitledSheet')}
                            cover={sheet.coverImg ?? sheet.artwork}
                            onPress={() =>
                                navigate(ROUTE_PATH.PLUGIN_SHEET_DETAIL, {
                                    sheetInfo: sheet,
                                    pluginHash,
                                })
                            }
                        />
                    ))}
                </CardRail>
            ) : (
                <View style={styles.emptyBlock}>
                    <Text
                        style={[
                            styles.emptyTip,
                            { color: palette.textTertiary },
                        ]}
                    >
                        {noPlugin
                            ? t('home.recommendNoPlugin')
                            : !attempted
                            ? t('home.recommendLoading')
                            : t('home.recommendEmpty')}
                    </Text>
                    {noPlugin ? <InstallPluginCta /> : null}
                </View>
            )}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        flex1: {
            flex: 1,
        },
        scrollContent: {
            // 底部留白交给 TabBar 之外的 MusicBar，这里只保留基础呼吸感
            paddingBottom: rpx(32),
            // 宽屏下让内容列可靠居中（alignSelf 在 ScrollView 内不一定生效，
            // 用 alignItems 从父级约束，双保险）
            alignItems: 'center',
        },
        inner: {
            width: '100%',
        },
        innerWide: {
            // 折叠展开 / 平板横屏上限制内容宽度并真正居中：
            // maxWidth 用固定 dp（rpx 以短边为基准会在横屏失真），
            // marginHorizontal:auto 比 alignSelf 在 ScrollView 里更可靠。
            maxWidth: MAX_CONTENT_WIDTH,
            width: '100%',
            alignSelf: 'center',
            marginHorizontal: 'auto',
        },
        duoRow: {
            flexDirection: 'row',
            gap: rpx(24),
            alignItems: 'flex-start',
        },
        section: {
            marginTop: rpx(36),
        },
        sectionHeaderWrapper: {
            paddingHorizontal: rpx(32),
        },
        emptyBlock: {
            alignItems: 'center',
        },
        emptyTip: {
            fontSize: rpx(24),
            lineHeight: rpx(36),
            paddingHorizontal: rpx(32),
            textAlign: 'center',
        },
        emptyWrap: {
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: rpx(32),
        },
        emptyCard: {
            width: '100%',
            maxWidth: rpx(520),
            borderRadius: rpx(20),
            paddingVertical: rpx(40),
            paddingHorizontal: rpx(28),
            alignItems: 'center',
        },
        emptyTitle: {
            fontSize: rpx(18),
            fontWeight: '600',
        },
        emptyDesc: {
            marginTop: rpx(12),
            fontSize: rpx(13),
            lineHeight: rpx(20),
            textAlign: 'center',
        },
        emptyButton: {
            marginTop: rpx(24),
            borderRadius: rpx(999),
            paddingHorizontal: rpx(28),
            paddingVertical: rpx(12),
        },
        emptyButtonText: {
            fontSize: rpx(15),
            fontWeight: '600',
        },
    }),
);
