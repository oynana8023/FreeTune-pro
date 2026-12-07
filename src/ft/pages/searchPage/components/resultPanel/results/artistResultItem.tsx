import ListItem from "@ft/base/listItem";
import TitleAndTag from "@ft/components/mediaItem/titleAndTag";
import { useI18N } from "@ft/i18n";
import { ROUTE_PATH, useNavigate } from "@ft/router";
import { ImgAsset } from "@ft/tokens/assetsConst";
import React from "react";

interface IArtistResultsProps {
    item: IArtist.IArtistItem;
    index: number;
    pluginHash: string;
}
export default function ArtistResultItem(props: IArtistResultsProps) {
    const { item: artistItem, pluginHash } = props;
    const navigate = useNavigate();
    const { t } = useI18N();

    return (
        <ListItem
            withHorizontalPadding
            heightType="big"
            onPress={() => {
                navigate(ROUTE_PATH.ARTIST_DETAIL, {
                    artistItem: artistItem,
                    pluginHash,
                });
            }}>
            <ListItem.ListItemImage
                uri={artistItem.avatar}
                fallbackImg={ImgAsset.albumDefault}
            />
            <ListItem.Content
                description={
                    artistItem.desc
                        ? artistItem.desc
                        : `${artistItem.worksNum
                            ? t("searchPage.artistResultWorksNum", {
                                count: artistItem.worksNum,
                            })
                            : ""
                        }    ${artistItem.description ?? ""}`
                }
                title={
                    <TitleAndTag
                        title={artistItem.name}
                        tag={artistItem.platform}
                    />
                }
            />
        </ListItem>
    );
}
