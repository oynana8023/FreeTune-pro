/**
 * 板块：新碟速递
 *
 * 数据取自音源 `getTopLists()` 的「新碟速递」分组（网易云的新碟上架），
 * 取数逻辑统一在 `@ft/core/newReleases`，这里只负责渲染横向卡片。
 * 音源不提供该分组时整块不渲染，而不是留一个永远空的板块。
 */
import { loadNewReleases, toAlbumDetailItem } from "@ft/core/newReleases";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React, { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";

import { CardRail, SheetCard } from "./cardRail";
import SectionHeader from "./sectionHeader";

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
    /** 数据来自哪个音源插件：专辑页靠它反查插件，不能用 "netease" 糊弄 */
    const [albumPlatform, setAlbumPlatform] = useState("");

    useEffect(() => {
        let alive = true;
        loadNewReleases()
            .then(({ items, platform }) => {
                if (!alive) return;
                // 每次刷新换一批随机专辑，首页不总是那几张固定封面
                const shuffled = [...items].sort(() => Math.random() - 0.5);
                setAlbums(shuffled.slice(0, 8));
                setAlbumPlatform(platform);
            })
            .finally(() => onDoneRef.current?.());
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
