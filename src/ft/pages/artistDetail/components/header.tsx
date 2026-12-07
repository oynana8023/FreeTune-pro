import Image from "@ft/base/image";
import Tag from "@ft/base/tag";
import ThemeText from "@ft/base/themeText";
import { useI18N } from "@ft/i18n";
import { useParams } from "@ft/router";
import { ImgAsset } from "@ft/tokens/assetsConst";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { useAtomValue } from "jotai";
import React, { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

import { scrollToTopAtom } from "../store/atoms";


const headerHeight = rpx(350);

interface IHeaderProps {
    neverFold?: boolean;
}

export default function Header(props: IHeaderProps) {
    const { neverFold } = props;

    const { artistItem } = useParams<"artist-detail">();

    const heightValue = useSharedValue(headerHeight);
    const opacityValue = useSharedValue(1);
    const scrollToTopState = useAtomValue(scrollToTopAtom);

    const { t } = useI18N();

    const heightStyle = useAnimatedStyle(() => {
        return {
            height: heightValue.value,
            opacity: opacityValue.value,
        };
    });

    const avatar = artistItem.avatar?.startsWith("//")
        ? `https:${artistItem.avatar}`
        : artistItem.avatar;

    /** 折叠 */
    useEffect(() => {
        if (neverFold) {
            heightValue.value = withTiming(headerHeight);
            opacityValue.value = withTiming(1);
            return;
        }
        if (scrollToTopState) {
            heightValue.value = withTiming(headerHeight);
            opacityValue.value = withTiming(1);
        } else {
            heightValue.value = withTiming(0);
            opacityValue.value = withTiming(0);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, [scrollToTopState, neverFold]);

    return (
        <Animated.View style={[styles.wrapper, heightStyle]}>
            <View style={styles.headerWrapper}>
                <Image
                    emptySrc={ImgAsset.albumDefault}
                    uri={avatar}
                    style={styles.artist}
                />
                <View style={styles.info}>
                    <View style={styles.title}>
                        <ThemeText
                            fontSize="title"
                            style={styles.titleText}
                            numberOfLines={1}
                            ellipsizeMode="tail">
                            {artistItem?.name ?? ""}
                        </ThemeText>
                        {artistItem.platform ? (
                            <Tag tagName={artistItem.platform} />
                        ) : null}
                    </View>

                    {artistItem.fans ? (
                        <ThemeText
                            fontSize="subTitle"
                            fontColor="textSecondary">
                            {t("artistDetail.fansCount", {
                                count: artistItem.fans,
                            })}
                        </ThemeText>
                    ) : null}
                </View>
            </View>

            <ThemeText
                style={styles.description}
                numberOfLines={2}
                ellipsizeMode="tail"
                fontColor="textSecondary"
                fontSize="description">
                {artistItem?.description ?? ""}
            </ThemeText>
        </Animated.View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    wrapper: {
        // 原来写死 rpx(750)，折叠内屏/平板上右侧会空出来一条；改为跟随容器宽度
        width: "100%",
        height: headerHeight,
        zIndex: 1,
    },
    artist: {
        width: rpx(168),
        height: rpx(168),
        borderRadius: rpx(84),
    },
    headerWrapper: {
        width: "100%",
        paddingTop: rpx(24),
        paddingHorizontal: rpx(32),
        height: rpx(240),
        flexDirection: "row",
        alignItems: "center",
    },
    info: {
        flex: 1,
        marginLeft: rpx(28),
        justifyContent: "space-around",
        height: rpx(150),
    },
    title: {
        flexDirection: "row",
        alignItems: "center",
    },
    titleText: {
        marginRight: rpx(18),
        maxWidth: rpx(420),
    },
    description: {
        marginTop: rpx(16),
        width: "100%",
        paddingHorizontal: rpx(32),
    },
    }),
);
