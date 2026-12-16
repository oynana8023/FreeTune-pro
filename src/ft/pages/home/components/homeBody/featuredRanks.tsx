import Text from "@ft/base/appText";
import FastImage from "@ft/base/fastImage";
import Icon from "@ft/base/icon";
import { SkeletonSongRow } from "@ft/base/skeleton";
import { showPanel } from "@ft/components/panels/usePanel";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { ImgAsset } from "@ft/tokens/assetsConst";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import { withTimeout, mapWithConcurrency } from "@ft/utils/asyncUtils";
import { trace } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";


import MusicSheet, { useFavorite } from "@/compat/musicSheet";
import PluginManager from "@/compat/pluginManager";
import TrackPlayer from "@/compat/trackPlayer";

import type { ILanguageData } from "@ft/types/core/i18n";

/**
 * 首页「排行榜」下的三个次级模块（每日更新的经典榜单，外显时尚名）：
 *   一路狂飙 ← 飙升榜 / 今日尝鲜 ← 新歌榜 / 大家都在听 ← 热歌榜
 *
 * 数据取自音源返回的榜单列表，按榜单标题关键词智能匹配；每个榜单调
 * getTopListDetail 第一页取前 8 首，以「封面在前、歌名歌手在后」的列表
 * 形式竖排展示。外层只显示时尚名，不标注原榜名、不加表情图标；
 * 点「完整榜单」仍把原始榜单项传给详情页，因此详情页标示的是原榜单名。
 *
 * 请求独立静默进行、带超时保护，不参与首页下拉刷新计数，避免拖慢首屏。
 */

interface FeaturedEntry {
    /** 内部稳定标识（也是请求状态 map 的键），不直接上屏 */
    alias: string;
    /** 对外显示的时尚名的 i18n key */
    aliasKey: keyof ILanguageData;
    /** 匹配到的榜单关键词（用于从榜单列表里找） */
    keywords: string[];
    /** 标识色 token（榜单卡的「时尚主题色」，跟随昼夜） */
    colorKey: "rankTrending" | "rankNew" | "rankHot";
}

const FEATURED: FeaturedEntry[] = [
    {
        alias: "trending",
        aliasKey: "featured.alias.trending",
        keywords: ["飙升", "上升", "trending", "飙升榜"],
        colorKey: "rankTrending",
    },
    {
        alias: "fresh",
        aliasKey: "featured.alias.new",
        keywords: ["新歌", "最新", "新歌榜", "new"],
        colorKey: "rankNew",
    },
    {
        alias: "popular",
        aliasKey: "featured.alias.hot",
        keywords: ["热歌", "热门", "热歌榜", "hot"],
        colorKey: "rankHot",
    },
];

/**
 * 关键词与榜单标题的匹配规则（isFeaturedRankTitle 与 matchRank 共用，
 * 保证「下方展示哪个榜、卡片区就剔除哪个榜」严格一致）。
 *
 * - 中文关键词（含中文字符/完整榜名）用子串匹配；
 * - 纯英文短词（new/hot/trending）用词边界匹配，避免误伤：
 *   "Newsweek"、"Hot Shot" 不该被当作新歌榜/热歌榜，旧实现 includes("new")
 *   会把这类合法榜单全部过滤掉，造成卡片区空、看起来像「一直加载中」。
 */
function keywordMatches(title: string, keyword: string): boolean {
    const lower = title.toLowerCase();
    const kw = keyword.toLowerCase();
    if (/[\u4e00-\u9fa5]/.test(kw)) {
        return lower.includes(kw);
    }
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`).test(lower);
}

/**
 * 判断某个榜单是否属于已在下方单独展示的三个次级模块之一。
 * 供首页排行榜卡片区调用：这三个榜已在外部单独成块，卡片区不再重复展示，
 * 只在「全部榜单」页里保留入口。匹配规则与 matchRank 完全一致。
 */
export function isFeaturedRankTitle(title?: string): boolean {
    if (!title) return false;
    return FEATURED.some(feature =>
        feature.keywords.some(k => keywordMatches(title, k)),
    );
}

/** 排行榜条目（与 homeBody TopListEntry 同构，避免循环引用在此重声明） */
interface RankItem {
    item: IMusic.IMusicSheetItemBase;
    hash: string;
    cover?: string;
}

interface IProps {
    /** 排行榜板块已加载的榜单列表，用于匹配三个经典榜 */
    ranks: RankItem[];
}

/** 从榜单列表里按关键词匹配目标榜单（标题包含任一关键词即命中） */
function matchRank(
    ranks: RankItem[],
    keywords: string[],
): RankItem | undefined {
    return ranks.find(entry =>
        keywords.some(k => keywordMatches(entry.item?.title ?? "", k)),
    );
}

const REQ_TIMEOUT = 6000;
const SONGS_LIMIT = 8;

interface ModuleState {
    songs: IMusic.IMusicItem[];
    loading: boolean;
}

/**
 * 单曲行：无白底框，直接融入页面底色，仅用一条极淡分割线与下一首隔开；
 * 右侧提供「喜欢」与「更多操作」两个入口，复用 App 内既有的收藏与操作面板。
 */
function FeaturedSongRow({
    song,
    allSongs,
}: {
    song: IMusic.IMusicItem;
    allSongs: IMusic.IMusicItem[];
}) {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const isFavorite = useFavorite(song);

    return (
        <Pressable hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t("featured.viewA11y", {
                title: `${song.title} · ${song.artist ?? t("timeline.unknownArtist")}`,
            })}
            onPress={() =>
                TrackPlayer.playWithReplacePlayList(song, allSongs)
            }
            style={({ pressed }) => [
                styles.songRow,
                { backgroundColor: pressed ? palette.accentSoft : "transparent" },
            ]}>
            <FastImage
                style={styles.cover}
                source={song.artwork}
                placeholderSource={ImgAsset.albumDefault}
            />
            <View style={styles.songInfo}>
                <Text
                    numberOfLines={1}
                    style={[styles.songTitle, { color: palette.text }]}>
                    {song.title}
                </Text>
                <Text
                    numberOfLines={1}
                    style={[
                        styles.songArtist,
                        { color: palette.textTertiary },
                    ]}>
                    {song.artist ?? t("timeline.unknownArtist")}
                </Text>
            </View>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                isFavorite ? t("player.a11y.unlike") : t("player.a11y.like")
            }
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                onPress={() => {
                    if (isFavorite) {
                        MusicSheet.removeMusic(MusicSheet.defaultSheet.id, song);
                    } else {
                        MusicSheet.addMusic(MusicSheet.defaultSheet.id, song);
                    }
                }}
                style={styles.songAction}>
                <Icon
                    name={isFavorite ? "heart" : "heart-outline"}
                    size={rpx(38)}
                    color={isFavorite ? palette.favorite : palette.textSecondary}
                />
            </Pressable>
            <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("player.a11y.more")}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                onPress={() => showPanel("MusicItemOptions", { musicItem: song })}
                style={styles.songAction}>
                <Icon
                    name="ellipsis-vertical"
                    size={rpx(38)}
                    color={palette.textSecondary}
                />
            </Pressable>
        </Pressable>
    );
}

export default function FeaturedRanks({ ranks }: IProps) {
    const palette = useConceptPalette();
    const { t } = useI18N();
    const navigate = useNavigate();
    const [states, setStates] = useState<Record<string, ModuleState>>({});

    // 每个时尚名对应的榜单（只在 ranks 内容变化时重算）
    const matched = useMemo(
        () =>
            FEATURED.map(feature => ({
                feature,
                rank: matchRank(ranks, feature.keywords),
            })),
        [ranks],
    );

    /**
     * ranks 的「内容签名」：父组件每次渲染都可能传入新的数组引用，
     * 若直接依赖 ranks / matched，请求 effect 会被反复重跑，
     * 状态被重置回 loading:true，结果永远追不上重置 —— 表现为
     * 三个榜单永久停在「正在挑选好歌…」。
     * 这里用签名做门控，内容不变就绝不重发请求。
     */
    const rankSignature = useMemo(
        () =>
            ranks
                .map(
                    r =>
                        `${r.hash}|${r.item?.id ?? ""}|${r.item?.title ?? ""}`,
                )
                .join("~"),
        [ranks],
    );

    /* 签名门控下 effect 读到的始终是最新一轮 matched */
    const matchedRef = useRef(matched);
    matchedRef.current = matched;

    // 对每个匹配到的榜单静默拉取前 8 首（并发 + 超时，不阻塞首屏）
    useEffect(() => {
        let alive = true;
        const targets = matchedRef.current.filter(m => !!m.rank);
        trace(
            "[home] featured ranks=" +
                ranks.length +
                " matched=" +
                matchedRef.current
                    .map(m => `${m.feature.alias}:${m.rank?.item?.title ?? "未匹配"}`)
                    .join("|"),
        );
        if (!targets.length)
            return () => {
                alive = false;
            };

        // 先标记加载中；已有结果的不重置，避免重复请求把内容翻回 loading
        setStates(prev => {
            const next = { ...prev };
            targets.forEach(({ feature }) => {
                const current = prev[feature.alias];
                if (current && !current.loading) {
                    return;
                }
                next[feature.alias] = { songs: [], loading: true };
            });
            return next;
        });

        mapWithConcurrency(targets, 3, async ({ feature, rank }) => {
            if (!rank)
                return {
                    alias: feature.alias,
                    songs: [] as IMusic.IMusicItem[],
                };
            try {
                const result = await withTimeout(
                    Promise.resolve(
                        PluginManager.getByHash(
                            rank.hash,
                        )?.methods?.getTopListDetail?.(rank.item, 1),
                    ),
                    REQ_TIMEOUT,
                    null,
                );
                return {
                    alias: feature.alias,
                    songs: (result?.musicList ?? []).slice(0, SONGS_LIMIT),
                };
            } catch (e) {
                trace(
                    "[home] featured detail fail " +
                        feature.alias +
                        " hash=" +
                        rank.hash +
                        " " +
                        String(e),
                );
                return {
                    alias: feature.alias,
                    songs: [] as IMusic.IMusicItem[],
                };
            }
        })
            .then(results => {
                if (!alive) return;
                trace(
                    "[home] featured detail: " +
                        results
                            .map(r => `${r.alias}=${r.songs.length}首`)
                            .join("|"),
                );
                setStates(prev => {
                    const next = { ...prev };
                    results.forEach(r => {
                        next[r.alias] = { songs: r.songs, loading: false };
                    });
                    return next;
                });
            })
            .catch(() => {
                if (!alive) return;
                setStates(prev => {
                    const next = { ...prev };
                    targets.forEach(({ feature }) => {
                        next[feature.alias] = { songs: [], loading: false };
                    });
                    return next;
                });
            });

        return () => {
            alive = false;
        };
        // ranks.length 仅用于 trace 日志，内容已在 rankSignature 里体现；
        // 若把数组本身放进依赖，父组件重渲染就会重发请求（正是此前永久 loading 的成因）。
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rankSignature]);

    const visible = matched.filter(m => !!m.rank);
    if (!visible.length) return null;

    return (
        <View style={styles.wrapper}>
            {visible.map(({ feature, rank }) => {
                const state = states[feature.alias] ?? {
                    songs: [],
                    loading: true,
                };
                return (
                    <View key={feature.alias} style={styles.module}>
                        <View style={styles.header}>
                            <View style={styles.titleGroup}>
                                <Text
                                    style={[
                                        styles.alias,
                                        { color: palette[feature.colorKey] },
                                    ]}>
                                    {rank?.item?.title ?? t(feature.aliasKey)}
                                </Text>
                                <View
                                    style={[
                                        styles.dailyTag,
                                        { backgroundColor: palette.accentSoft },
                                    ]}>
                                    <Text
                                        style={[
                                            styles.dailyTagText,
                                            { color: palette.accent },
                                        ]}>
                                         {t("featured.daily")}
                                    </Text>
                                </View>
                            </View>
                            <Pressable hitSlop={8}
                                accessibilityRole="button"
                                accessibilityLabel={t("featured.viewA11y", {
                                    title:
                                        rank?.item?.title ??
                                        t("featured.fullTitle"),
                                })}
                                onPress={() =>
                                    rank &&
                                    navigate(ROUTE_PATH.TOP_LIST_DETAIL, {
                                        pluginHash: rank.hash,
                                        topList: rank.item,
                                    })
                                }
                                style={({ pressed }) => [
                                    styles.more,
                                    {
                                        borderColor: palette.divider,
                                        opacity: pressed ? 0.6 : 1,
                                    },
                                ]}>
                                <Text
                                    style={[
                                        styles.moreText,
                                        { color: palette.textSecondary },
                                    ]}>
                                    {t("featured.more")}
                                </Text>
                            </Pressable>
                        </View>
                        {state.songs.length ? (
                            <View style={styles.list}>
                                {state.songs.map((song, index) => (
                                    <FeaturedSongRow
                                        key={`${song.platform}-${song.id}-${index}`}
                                        song={song}
                                        allSongs={state.songs}
                                    />
                                ))}
                            </View>
                        ) : state.loading ? (
                            <View style={styles.list}>
                                {[0, 1, 2, 3].map(i => (
                                    <SkeletonSongRow key={i} />
                                ))}
                            </View>
                        ) : (
                            <View style={styles.loadingRow}>
                                <Text
                                    style={[
                                        styles.loadingText,
                                        { color: palette.textTertiary },
                                    ]}>
                                    {t("featured.empty")}
                                </Text>
                            </View>
                        )}
                    </View>
                );
            })}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        marginTop: rpx(28),
    },
    module: {
        marginBottom: rpx(24),
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: rpx(32),
        marginBottom: rpx(16),
    },
    titleGroup: {
        flexDirection: "row",
        alignItems: "center",
        flexShrink: 1,
    },
    alias: {
        fontSize: rpx(42),
        fontWeight: "800",
        letterSpacing: rpx(1),
        lineHeight: rpx(54),
    },
    dailyTag: {
        marginLeft: rpx(14),
        paddingHorizontal: rpx(14),
        paddingVertical: rpx(5),
        borderRadius: rpx(20),
    },
    dailyTagText: {
        fontSize: rpx(18),
        fontWeight: "600",
    },
    more: {
        flexShrink: 0,
        paddingHorizontal: rpx(18),
        paddingVertical: rpx(9),
        borderRadius: rpx(24),
        borderWidth: StyleSheet.hairlineWidth,
    },
    moreText: {
        fontSize: rpx(21),
        fontWeight: "600",
    },
    list: {
        paddingHorizontal: rpx(32),
    },
    songRow: {
        flexDirection: "row",
        alignItems: "center",
        minHeight: rpx(112),
        paddingVertical: rpx(12),
        paddingHorizontal: rpx(8),
        borderRadius: rpx(12),
    },
    cover: {
        width: rpx(92),
        height: rpx(92),
        borderRadius: rpx(12),
        marginRight: rpx(18),
    },
    songInfo: {
        flex: 1,
        justifyContent: "center",
        overflow: "hidden",
    },
    songTitle: {
        fontSize: rpx(27),
        fontWeight: "700",
        lineHeight: rpx(38),
    },
    songArtist: {
        fontSize: rpx(21),
        lineHeight: rpx(32),
        marginTop: rpx(2),
    },
    songAction: {
        width: rpx(60),
        height: rpx(60),
        alignItems: "center",
        justifyContent: "center",
        marginLeft: rpx(2),
    },
    loadingRow: {
        height: rpx(120),
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: rpx(32),
    },
    loadingText: {
        fontSize: rpx(22),
    },
    }),
);
