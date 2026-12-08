/**
 * 板块：新碟速递
 *
 * 数据来自音源 `getTopLists()` 里的「新碟速递」分组（网易云的「新碟上架」）。
 * 音源不提供专辑能力（探测不到该分组）时**整块不渲染**，
 * 而不是留一个永远空的板块。
 */
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { errorLog } from "@ft/utils/log";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import PluginManager from "@/compat/pluginManager";

import { CardRail, SheetCard } from "./cardRail";
import SectionHeader from "./sectionHeader";

/** 分组标题的匹配词：各家音源叫法不同，命中任一即视为新碟分组 */
const ALBUM_GROUP_HINTS = ["新碟", "新专辑", "new album"];

/**
 * 新碟速递卡片在音源里是 `source: "netease_album"`，
 * 而 getAlbumInfo 只认 `source: "netease"`，直接传原对象进专辑页必然空。
 * 这里做一次适配：source 归一 + 封面字段归一。
 */
export function toAlbumDetailItem(
    item: IMusic.IMusicSheetItemBase,
    platform?: string,
): Record<string, unknown> {
    const source = String(item.source ?? item.platform ?? "netease");
    return {
        ...item,
        source: source === "netease_album" ? "netease" : source,
        // platform 必须是音源插件自己的标识（如「夏风FreeTune」），
        // 专辑页靠它反查插件；这里写 "netease" 会导致查不到插件、整页报错
        platform: platform ?? item.platform,
        coverImg: item.coverImg ?? item.artwork,
        artwork: item.artwork ?? item.coverImg,
        worksNum: item.worksNum,
    };
}

interface IProps {
    refreshToken: number;
    onRefreshDone?: () => void;
}

export default function AlbumSection({ refreshToken, onRefreshDone }: IProps) {
    const { t } = useI18N();
    const navigate = useNavigate();
    const onDoneRef = useRef(onRefreshDone);
    onDoneRef.current = onRefreshDone;
    const [albums, setAlbums] = useState<IMusic.IMusicSheetItemBase[]>([]);
    /** 当前新碟数据来自哪个音源插件（专辑页要用它反查插件） */
    const [albumPlatform, setAlbumPlatform] = useState<string>("");

    useEffect(() => {
        let alive = true;
        const plugins = PluginManager.getSortedPluginsWithAbility("getTopLists");
        if (!plugins.length) {
            setAlbums([]);
            onDoneRef.current?.();
            return;
        }
        let activePlatform = "";
        (async () => {
            for (const plugin of plugins) {
                try {
                    const groups = await plugin.methods?.getTopLists?.();
                    const group = (groups ?? []).find(g => {
                        const title = String(g?.title ?? "").toLowerCase();
                        return ALBUM_GROUP_HINTS.some(hint =>
                            title.includes(hint.toLowerCase()),
                        );
                    });
                    const list = (group?.data ?? [])
                        .filter(item => item?.id)
                        .slice(0, 12);
                    if (list.length) {
                        // 记住出数据的插件标识，专辑页跳转要用
                        activePlatform = String(plugin.platform ?? "");
                        if (alive) setAlbums(list);
                        break;
                    }
                } catch (e) {
                    errorLog("新碟速递拉取失败", `${plugin.hash} ${String(e)}`);
                }
            }
            if (activePlatform && alive) {
                setAlbumPlatform(activePlatform);
            }
            onDoneRef.current?.();
        })();
        return () => {
            alive = false;
        };
    }, [refreshToken]);

    if (!albums.length) {
        return null;
    }

    return (
        <View style={styles.section}>
            <View style={styles.sectionHeaderWrapper}>
                <SectionHeader
                    title={t("home.albumTitle")}
                    actionText={t("home.allWithArrow")}
                    onAction={() => navigate(ROUTE_PATH.NEW_ALBUM_LIST)}
                />
            </View>
            <CardRail>
                {albums.map(item => (
                    <SheetCard
                        key={`${item.platform}-${item.id}`}
                        title={item.title ?? t("common.untitledAlbum")}
                        cover={item.coverImg ?? item.artwork}
                        onPress={() =>
                            navigate(ROUTE_PATH.ALBUM_DETAIL, {
                                albumItem: toAlbumDetailItem(
                                    item,
                                    albumPlatform || item.platform,
                                ) as unknown as IAlbum.IAlbumItem,
                            })
                        }
                    />
                ))}
            </CardRail>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        section: {
            marginTop: rpx(24),
        },
        sectionHeaderWrapper: {
            paddingHorizontal: rpx(16),
        },
    }),
);
