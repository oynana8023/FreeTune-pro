import AppBar from "@ft/base/appBar";
import FastImage from "@ft/base/fastImage";
import ListEmpty from "@ft/base/listEmpty";
import ListFooter from "@ft/base/listFooter";
import ThemeText from "@ft/base/themeText";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import PanelFullscreen from "@ft/components/panels/base/panelFullscreen";
import Comment from "@ft/components/panels/types/musicComment/comment";
import useComments from "@ft/components/panels/types/musicComment/useComments";
import { hidePanel } from "@ft/components/panels/usePanel";
import { useBreakpoint } from "@ft/hooks/useOrientation";
import { useI18N } from "@ft/i18n";
import { ImgAsset } from "@ft/tokens/assetsConst";
import { RequestStateCode } from "@ft/tokens/commonConst";
import globalStyle from "@ft/tokens/globalStyle";
import { MAX_CONTENT_WIDTH } from "@ft/tokens/uiTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { FlashList } from "@shopify/flash-list";
import React from "react";
import { StyleSheet, View } from "react-native";

interface IMusicCommentProps {
    musicItem: IMusic.IMusicItem;
}


export default function MusicComment(props: IMusicCommentProps) {
    const { musicItem } = props;

    const [reqState, comments, getMusicComments] = useComments(musicItem);
    const { t } = useI18N();
    const breakpoint = useBreakpoint();

    // 宽屏（折叠内屏/平板/分屏）下限制评论内容宽度并居中，
    // 避免单行过长、左右大片留白导致的阅读困难。
    const wideContentStyle =
        breakpoint !== "compact"
            ? {
                width: "100%" as const,
                maxWidth: MAX_CONTENT_WIDTH,
                alignSelf: "center" as const,
                flex: 1,
            }
            : globalStyle.fwflex1;

    const listBody = <FlashList
        ListHeaderComponent={comments?.length ? (
            <View style={styles.sortHeader}>
                <ThemeText fontSize="subTitle" fontWeight="bold">
                    {t("musicComment.hot")}
                </ThemeText>
                <ThemeText fontSize="description" fontColor="textSecondary">
                    {t("musicComment.count", { count: comments.length })}
                </ThemeText>
            </View>
        ) : null}
        ListFooterComponent={comments?.length ? <ListFooter state={reqState} onRetry={getMusicComments} /> : null}
        ListEmptyComponent={<ListEmpty state={reqState} onRetry={getMusicComments} />}
        renderItem={({ item }) => {
            return <Comment comment={item} />;
        }}
        onEndReachedThreshold={0.1}
        onEndReached={() => {
            if (reqState === RequestStateCode.IDLE || reqState === RequestStateCode.PARTLY_DONE) {
                getMusicComments();
            }
        }}
        data={comments}
    />;

    return (
        <PanelFullscreen>
            <VerticalSafeAreaView style={globalStyle.fwflex1}>
                <AppBar withStatusBar children={t("common.comment")} onBackPress={hidePanel} />
                <View style={wideContentStyle}>
                    <View style={styles.musicItemContainer}>
                        <FastImage
                            style={styles.musicItemArtwork}
                            source={musicItem?.artwork}
                            placeholderSource={ImgAsset.albumDefault}
                        />
                        <View style={styles.musicItemContent}>
                            <ThemeText fontSize="subTitle" numberOfLines={1}>
                                {musicItem.title}
                            </ThemeText>
                            <ThemeText
                                fontSize="description"
                                numberOfLines={1}
                                fontColor="textSecondary">
                                {musicItem.artist}
                            </ThemeText>
                        </View>
                    </View>
                    {listBody}
                </View>
            </VerticalSafeAreaView>
        </PanelFullscreen>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    musicItemContainer: {
        flexDirection: "row",
        alignItems: "center",
        gap: rpx(16),
        paddingHorizontal: rpx(24),
        height: rpx(120),
    },
    musicItemArtwork: {
        width: rpx(88),
        height: rpx(88),
        borderRadius: rpx(12),
    },
    musicItemContent: {
        flex: 1,
        gap: rpx(16),
    },
    sortHeader: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: rpx(24),
        paddingVertical: rpx(16),
    },
    }),
);
