import ListEmpty from '@ft/base/listEmpty';
import Loading from '@ft/base/loading';
import TypeTag from '@ft/base/typeTag';
import { hidePanel, showPanel } from '@ft/components/panels/usePanel';
import { useBreakpoint } from '@ft/hooks/useOrientation';
import i18n, { useI18N } from '@ft/i18n';
import { RequestStateCode } from '@ft/tokens/commonConst';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, {
    memo,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';

import { IPluginTopListResult } from '../store/atoms';

import TopListCard from './topListCard';

/** 标签栏内联展示上限，超出部分交给「更多」浮层，避免横向标签无限拉长 */
const MAX_INLINE_TAGS = 8;

/**
 * 常见平台标识 → 展示名。
 * 仅在「插件把多平台榜单塞进同一个分组」时用于生成标签名；
 * 插件自己分组时（group.title 有值）一律以插件给的标题为准。
 */
const PLATFORM_LABELS: Record<string, string> = {
    netease: 'platform.netease',
    qq: 'platform.qq',
    kugou: 'platform.kugou',
    kuwo: 'platform.kuwo',
    migu: 'platform.migu',
    bilibili: 'platform.bilibili',
};

/** 标签排序优先级：国内四大平台在前，其余按出现顺序追加 */
const PLATFORM_ORDER = ['netease', 'qq', 'kugou', 'kuwo', 'migu', 'bilibili'];

interface ISection {
    /** 稳定 key，仅用于 React 渲染，不参与插件协议 */
    key: string;
    title: string;
    data: IMusic.IMusicSheetItemBase[];
}

function platformLabelOf(item?: IMusic.IMusicSheetItemBase): string {
    const raw = String(item?.platform ?? (item as any)?.source ?? '').trim();
    if (!raw) {
        return '';
    }
    const key = PLATFORM_LABELS[raw.toLowerCase()];
    return key ? (i18n.t(key as any) as string) : raw;
}

/**
 * 把插件返回的分组整理成「标签 + 网格」结构。
 *
 * 两条路径：
 * 1. 插件已经按平台/分类分好组（>1 个有效分组）——直接一组一个标签；
 * 2. 插件只返回 1 个分组、但组内卡片带多个 platform（聚合音源常见做法，
 *    四平台榜单交错放进一个数组）——按 platform 拆成多个标签。
 *    单分组且只有一个 platform 时原样返回，不产生多余标签（单分组行为不变）。
 */
function buildSections(
    groups: IMusic.IMusicSheetGroupItem[] | undefined,
    defaultTitle: string,
): ISection[] {
    const valid = (groups ?? []).filter(group => group?.data?.length);
    if (!valid.length) {
        return [];
    }

    if (valid.length > 1) {
        return valid.map((group, index) => ({
            key: `group-${index}`,
            title: group.title || defaultTitle,
            data: group.data,
        }));
    }

    const only = valid[0];
    if (!only) {
        return [];
    }
    const byPlatform = new Map<string, IMusic.IMusicSheetItemBase[]>();
    only.data.forEach(item => {
        const raw = String(
            item?.platform ?? (item as any)?.source ?? '',
        ).trim();
        if (!raw) {
            return;
        }
        const bucket = byPlatform.get(raw);
        if (bucket) {
            bucket.push(item);
        } else {
            byPlatform.set(raw, [item]);
        }
    });

    if (byPlatform.size <= 1) {
        return [
            {
                key: 'group-0',
                title: only.title || defaultTitle,
                data: only.data,
            },
        ];
    }

    const keys = Array.from(byPlatform.keys());
    keys.sort((a, b) => {
        const ai = PLATFORM_ORDER.indexOf(a.toLowerCase());
        const bi = PLATFORM_ORDER.indexOf(b.toLowerCase());
        if (ai === bi) {
            return 0;
        }
        if (ai < 0) {
            return 1;
        }
        if (bi < 0) {
            return -1;
        }
        return ai - bi;
    });

    return keys.map((platform, index) => {
        const data = byPlatform.get(platform) ?? [];
        return {
            key: `platform-${platform}-${index}`,
            title: platformLabelOf(data[0]) || defaultTitle,
            data,
        };
    });
}

interface IBoardPanelProps {
    hash: string;
    topListData: IPluginTopListResult;
    refreshing?: boolean;
    onRefresh?: () => void;
}

function BoardPanel(props: IBoardPanelProps) {
    const { hash, topListData, refreshing, onRefresh } = props ?? {};
    const breakpoint = useBreakpoint();
    const palette = useConceptPalette();
    const { t } = useI18N();
    // RN 0.88 的 ScrollView 是函数组件，实例类型改用组件导出的 instance 类型
    const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
    const numColumns =
        breakpoint === 'expanded' ? 5 : breakpoint === 'medium' ? 4 : 3;

    const sections = useMemo(
        () => buildSections(topListData?.data, t('common.default')),
        [topListData?.data, t],
    );

    const [sectionIndex, setSectionIndex] = useState(0);

    // 刷新 / 切歌单后分组数量可能变少，把越界索引 clamp 回合法范围
    useEffect(() => {
        setSectionIndex(prev => {
            const max = Math.max(sections.length - 1, 0);
            return prev > max ? max : prev;
        });
    }, [sections.length]);

    const activeIndex = Math.min(
        sectionIndex,
        Math.max(sections.length - 1, 0),
    );
    const activeSection = sections[activeIndex];

    /** 切换分组：只换数据源，item 对象原样透传，避免详情二次加载失败 */
    const selectSection = useCallback((index: number) => {
        setSectionIndex(index);
        scrollRef.current?.scrollTo({ y: 0, animated: false });
    }, []);

    const openTagPanel = useCallback(() => {
        showPanel('SheetTags', {
            tags: [
                {
                    data: sections.map((section, index) => ({
                        id: String(index),
                        title: section.title,
                        platform: section.key,
                    })),
                },
            ],
            onTagPressed(tag: ICommon.IUnique) {
                const index = tag?.id ? Number(tag.id) : 0;
                if (Number.isFinite(index)) {
                    selectSection(index);
                }
                hidePanel();
            },
        });
    }, [sections, selectSection]);

    if (topListData?.state === RequestStateCode.ERROR) {
        // 落到下方 ListEmpty 错误态重试，不在这里用转圈吞掉
    } else if (topListData?.state !== RequestStateCode.FINISHED) {
        return <Loading />;
    }

    const hasData = sections.length > 0;
    const hasTabs = sections.length > 1;
    const inlineSections = hasTabs
        ? sections.slice(
              0,
              sections.length > MAX_INLINE_TAGS
                  ? MAX_INLINE_TAGS - 1
                  : sections.length,
          )
        : [];
    const showMoreTag = hasTabs && sections.length > MAX_INLINE_TAGS;

    return (
        <ScrollView
            ref={scrollRef}
            style={style.scroll}
            showsVerticalScrollIndicator={false}
            refreshControl={
                <RefreshControl
                    refreshing={!!refreshing}
                    onRefresh={onRefresh}
                    colors={[palette.accent]}
                    tintColor={palette.accent}
                    title={t('topList.refreshing')}
                    titleColor={palette.textSecondary}
                />
            }
        >
            {!hasData ? (
                <ListEmpty state={topListData?.state} onRetry={onRefresh} />
            ) : null}
            {hasTabs ? (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={style.tagBar}
                    contentContainerStyle={style.tagBarContent}
                >
                    {inlineSections.map((section, index) => (
                        <TypeTag
                            key={section.key}
                            title={section.title}
                            selected={index === activeIndex}
                            onPress={() => selectSection(index)}
                        />
                    ))}
                    {showMoreTag ? (
                        <TypeTag
                            title={t('topList.allGroups')}
                            selected={activeIndex >= inlineSections.length}
                            onPress={openTagPanel}
                        />
                    ) : null}
                </ScrollView>
            ) : null}
            {activeSection ? (
                <View
                    style={[style.section, hasTabs ? style.sectionTight : null]}
                >
                    <View style={style.grid}>
                        {activeSection.data.map((item, index) => (
                            <View
                                key={`${item.platform}-${item.id}-${index}`}
                                style={[
                                    style.gridItem,
                                    { width: `${100 / numColumns}%` },
                                ]}
                            >
                                <TopListCard pluginHash={hash} item={item} />
                            </View>
                        ))}
                    </View>
                </View>
            ) : null}
        </ScrollView>
    );
}

export default memo(
    BoardPanel,
    (prev, curr) =>
        prev.topListData === curr.topListData &&
        prev.refreshing === curr.refreshing &&
        prev.hash === curr.hash,
);

const style = responsiveStyles(() =>
    StyleSheet.create({
        scroll: {
            flex: 1,
        },
        tagBar: {
            flexGrow: 0,
            marginTop: rpx(20),
        },
        tagBarContent: {
            alignItems: 'center',
            paddingHorizontal: rpx(8),
        },
        section: {
            marginTop: rpx(28),
            marginBottom: rpx(12),
            marginHorizontal: rpx(24),
        },
        sectionTight: {
            marginTop: rpx(24),
        },
        grid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            marginTop: rpx(4),
        },
        gridItem: {
            alignItems: 'center',
            justifyContent: 'flex-start',
            marginBottom: rpx(8),
        },
    }),
);
