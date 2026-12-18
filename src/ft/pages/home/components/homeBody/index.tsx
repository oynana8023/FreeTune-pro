import Text from '@ft/base/appText';
import InstallPluginCta from '@ft/base/installPluginCta';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import { useI18N } from '@ft/i18n';
import { homeRefreshAtom } from '@ft/pages/home/refreshAtom';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { MAX_CONTENT_WIDTH } from '@ft/tokens/uiTokens';
import {
    mapWithConcurrency,
    withTimeout,
    withTimeoutKeepFetching,
} from '@ft/utils/asyncUtils';
import {
    getDiscoverCacheKey,
    getMemoryCache,
    writeDiscoverCache,
    writeDiscoverCacheSilent,
    useDiscoverDataVersion,
} from '@ft/utils/discoverPrefetch';
import { errorLog, trace } from '@ft/utils/log';
import { CACHE_TTL, isFresh, readEnvelope } from '@ft/utils/queryCache';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import { normalizeSheetTags } from '@ft/utils/sheetTags';
import { resolveTopListCover } from '@ft/utils/topListCover';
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
import ArtistWallSection from './artistWallSection';
import { CardRail, SheetCard } from './cardRail';
import FeaturedRanks, { isFeaturedRankTitle } from './featuredRanks';
import FeaturedSection from './featuredSection';
import ForYouSection from './forYouSection';
import FreeSection from './freeSection';
import MvWallSection from './mvWallSection';
import SectionHeader from './sectionHeader';
import SectionSkeleton from './sectionSkeleton';

/** 单个插件请求的超时上限，防止 hang 住导致刷新永不结束 */
const REQ_TIMEOUT = 6000;

/**
 * 下拉转圈的初始板块计数闸门：各板块结束（含失败）回调递减到 0 即停转圈；
 * 板块按能力条件渲染，实际回调数可能与此值不同，另有 12s 总闸门兜底，绝不一直转。
 */
const SECTION_COUNT = 8;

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
 * 双大卡「今日精选 ｜ 最新专辑」→ 免费听 → 排行榜 → 歌手墙 → 歌单横轨 → MV 墙 → 为你推荐；
 * 问候/天气/语录横幅由 NavBar 渲染在顶栏。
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
                {/* 双大卡：今日精选 ｜ 最新专辑 */}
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
                {/* 四入口板块：免费听 ｜ 排行榜 ｜ 歌手墙 ｜ MV 墙 */}
                {showTop ? (
                    <FreeSection
                        refreshToken={refreshToken}
                        onRefreshDone={onSectionDone}
                    />
                ) : null}
                {showTop ? (
                    <TopListSection
                        refreshToken={refreshToken}
                        onRefreshDone={onSectionDone}
                    />
                ) : null}
                {showArtist ? (
                    <ArtistWallSection
                        refreshToken={refreshToken}
                        onRefreshDone={onSectionDone}
                    />
                ) : null}
                {showSheets ? (
                    <SheetsSection
                        refreshToken={refreshToken}
                        onRefreshDone={onSectionDone}
                    />
                ) : null}
                {showMv ? (
                    <MvWallSection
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

type TopListEntry = {
    item: IMusic.IMusicSheetItemBase;
    hash: string;
    /** 已解析好的封面（可能是榜单 logo，也可能是第一首歌的封面） */
    cover?: string;
};

/**
 * 卡片区展示专用：剔除已在下方单独成块的一路狂飙/今日尝鲜/大家都在听，
 * 再从剩余榜单里取前 6 展示。只作用于「展示」，不写入缓存、不影响 allRanks——
 * 后者需保留完整榜单列表，否则 FeaturedRanks 无法再匹配到这三个榜。
 * 过滤规则与次级模块完全共用，保证「外面展示哪个榜、卡片区就剔除哪个榜」。
 */
function withoutFeatured(list: TopListEntry[]): TopListEntry[] {
    return list
        .filter(entry => !isFeaturedRankTitle(entry.item?.title))
        .slice(0, 6);
}

/** 板块二：音乐排行 · 独属于你 */
function TopListSection({ refreshToken, onRefreshDone }: SectionRefreshProps) {
    const { t } = useI18N();
    const palette = useConceptPalette();
    const navigate = useNavigate();
    const onRefreshDoneRef = useRef(onRefreshDone);
    onRefreshDoneRef.current = onRefreshDone;
    const cacheKey = getDiscoverCacheKey('topList');
    // 首帧读内存快照/磁盘缓存，避免启动空白
    const [items, setItems] = useState<TopListEntry[]>(() =>
        withoutFeatured(
            getMemoryCache<TopListEntry[]>(cacheKey) ??
                readEnvelope<TopListEntry[]>(cacheKey)?.data ??
                [],
        ),
    );
    // 是否已经真正发起过一次榜单请求：区分「还没试」「试过但失败/空」，
    // 这是消除「一直处于加载中」的关键——失败必须落到明确终态。
    const [attempted, setAttempted] = useState(false);
    const [noPlugin, setNoPlugin] = useState(false);
    const dataVersion = useDiscoverDataVersion();
    // 完整榜单列表（不限前 6），供「一路狂飙/今日尝鲜/大家都在听」匹配
    const [allRanks, setAllRanks] = useState<TopListEntry[]>([]);
    // 骨架屏只在「真的在等第一份数据」时出现；命中缓存的板块首帧就有内容，不会闪
    const [loading, setLoading] = useState(items.length === 0);

    // 后台刷新落地后自动重读缓存刷新 UI
    useEffect(() => {
        if (dataVersion > 0) {
            const data =
                getMemoryCache<TopListEntry[]>(cacheKey) ??
                readEnvelope<TopListEntry[]>(cacheKey)?.data;
            if (data?.length) {
                setItems(withoutFeatured(data));
                setAllRanks(data);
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

        const plugins =
            PluginManager.getSortedPluginsWithAbility('getTopLists');
        trace('[home] topList plugins=' + plugins.length);
        if (!plugins.length) {
            trace('[home] noPlugin -> 显示无插件态');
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

        const env = readEnvelope<TopListEntry[]>(cacheKey);

        // 命中缓存先秒出（展示过滤三类榜，allRanks 保留完整）
        if (env?.data?.length) {
            setItems(withoutFeatured(env.data));
            setAllRanks(env.data);
        }
        // 非强制且缓存新鲜：不再请求
        if (
            refreshToken === 0 &&
            env?.data?.length &&
            isFresh(env.ts, CACHE_TTL.DISCOVER)
        ) {
            finish();
            return () => {
                alive = false;
            };
        }

        (async () => {
            // 依次尝试各插件，取到榜单即止（每个请求带前台超时，后台续跑落地）
            let done = false;
            for (const plugin of plugins) {
                try {
                    // 前台只等 REQ_TIMEOUT；超时立即放行结束转圈，但请求在后台
                    // 继续跑完并通过 onSettled 落地缓存——下次进入即秒出。
                    // 这比旧的 withTimeout（超时丢弃结果）少一次白等。
                    const groups = await withTimeoutKeepFetching(
                        Promise.resolve(plugin.methods?.getTopLists?.()).catch(
                            () => null,
                        ),
                        REQ_TIMEOUT,
                        null,
                        lateGroups => {
                            const lateFlat = (lateGroups ?? []).flatMap(
                                g => g?.data ?? [],
                            );
                            if (lateFlat.length) {
                                commitRanks(lateFlat, plugin);
                            }
                        },
                    );
                    const flat = (groups ?? []).flatMap(g => g?.data ?? []);
                    trace(
                        '[home] plugin ' +
                            plugin.hash +
                            ' groups=' +
                            (groups?.length ?? 0) +
                            ' flat=' +
                            flat.length,
                    );
                    if (alive && flat.length) {
                        done = true;
                        commitRanks(flat, plugin);
                        break;
                    }
                } catch (e) {
                    // 该插件榜单拉取失败，换下一个；记录插件便于定位音源问题
                    errorLog(
                        '插件 getTopLists 失败',
                        `${plugin.hash} ${String(e)}`,
                    );
                }
            }
            // 成功分支已提前 finish；这里只兜底所有插件都失败的情况。
            // attempted 已在 effect 开头置 true，故失败时不会停在「正在加载」。
            if (!done) {
                trace('[home] 所有插件榜单均失败/为空，转为空态');
                finish();
            }

            // 把一次榜单结果落地：UI 秒出 + 写缓存 + 仅对展示用的少量榜单补封面。
            function commitRanks(
                flat: IMusic.IMusicSheetItemBase[],
                plugin: (typeof plugins)[number],
            ) {
                // 完整榜单（可能几十个）都保留：allRanks 供三个次级模块匹配；
                // 卡片区由 withoutFeatured 过滤并取前 6。
                const all: TopListEntry[] = flat.map(item => ({
                    item,
                    hash: plugin.hash,
                    cover: item.coverImg ?? item.artwork,
                }));
                if (alive) {
                    setItems(withoutFeatured(all));
                    setAllRanks(all);
                }
                writeDiscoverCache(cacheKey, all);
                // 立即结束本板块转圈；封面解析完全放到后台静默进行。
                finish();

                // 性能关键：只对卡片区真正展示的前 6 个榜单解析封面。
                // 旧实现对全部几十个榜单逐个请求详情（3 并发 × 最长 3s），
                // 长时间占住 JS 线程，是下拉刷新后整体卡顿的主因之一。
                const display = withoutFeatured(all);
                mapWithConcurrency(display, 3, async entry => ({
                    ...entry,
                    cover: await withTimeout(
                        resolveTopListCover(plugin, entry.item),
                        Math.min(REQ_TIMEOUT, 3000),
                        entry.cover,
                    ),
                }))
                    .then(resolved => {
                        if (!alive) return;
                        // 把解析好的封面合并回完整列表，保持 allRanks 完整，
                        // 但只更新卡片区展示的条目；静默写缓存，不 bump 版本，
                        // 避免触发所有订阅板块重渲染。
                        const coverById = new Map(
                            resolved.map(r => [
                                `${r.hash}-${r.item.id}`,
                                r.cover,
                            ]),
                        );
                        const merged = all.map(entry => {
                            const c = coverById.get(
                                `${entry.hash}-${entry.item.id}`,
                            );
                            return c !== undefined
                                ? { ...entry, cover: c }
                                : entry;
                        });
                        setItems(withoutFeatured(merged));
                        setAllRanks(merged);
                        writeDiscoverCacheSilent(cacheKey, merged);
                    })
                    .catch(e =>
                        errorLog(
                            '排行榜封面后台解析失败',
                            `${plugin.hash} ${String(e)}`,
                        ),
                    );
            }
        })();
        return () => {
            alive = false;
        };
    }, [refreshToken, cacheKey]);

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader
                    title={t('home.rankTitle')}
                    actionText={t('home.allWithArrow')}
                    onAction={() => navigate(ROUTE_PATH.TOP_LIST)}
                />
            </View>
            {!items.length && loading ? (
                <SectionSkeleton count={4} />
            ) : items.length ? (
                <CardRail>
                    {items.map(({ item, hash, cover }) => (
                        <SheetCard
                            key={`${hash}-${item.id}`}
                            title={item.title ?? t('home.rankItemFallback')}
                            cover={cover}
                            onPress={() =>
                                navigate(ROUTE_PATH.TOP_LIST_DETAIL, {
                                    pluginHash: hash,
                                    topList: item,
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
                            ? t('home.rankNoPlugin')
                            : !attempted
                            ? t('home.rankLoading')
                            : t('home.rankEmpty')}
                    </Text>
                    {noPlugin ? <InstallPluginCta /> : null}
                </View>
            )}
            {/* 三个次级榜单模块：一路狂飙 / 今日尝鲜 / 大家都在听 */}
            <FeaturedRanks ranks={allRanks} />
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
