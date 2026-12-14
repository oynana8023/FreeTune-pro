import Icon from "@ft/base/icon";
import { SkeletonSongRow } from "@ft/base/skeleton";
import ThemeText from "@ft/base/themeText";
import { useI18N } from "@ft/i18n";
import { RequestStateCode } from "@ft/tokens/commonConst";
import { useConceptPalette } from "@ft/tokens/conceptTokens";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";

import { inferEmptyOwner } from "@/ft/core/emptyReason";

interface IEmptyProps {
    state: RequestStateCode
    onRetry?: () => void;
}
export default function ListEmpty(props: IEmptyProps) {
    const { state, onRetry } = props;

    const { t } = useI18N();
    const palette = useConceptPalette();

    const owner = inferEmptyOwner();
    if (state === RequestStateCode.FINISHED || state === RequestStateCode.PARTLY_DONE) {
        return <View style={style.wrapper}>
            <ThemeText fontSize="title">
                {t("common.emptyList")}
            </ThemeText>
            {/* 真空数据也要说清「换一家源试试」，而不是只留一句拟声词 */}
            {owner === "source" ? (
                <ThemeText
                    fontSize="subTitle"
                    fontColor="textSecondary"
                    style={style.errorHint}>
                    {t("empty.hint.source")}
                </ThemeText>
            ) : null}
        </View>;
    } else if (state === RequestStateCode.PENDING_FIRST_PAGE) {
        // 首屏加载改用骨架行：列表页里转圈+「加载中」会把视线拉到中间，
        // 骨架则直接示意「下面会长出一列内容」，与结果出现后的排布一致。
        return <View
            accessibilityRole="progressbar"
            accessibilityLabel={t("common.loading")}
            style={style.skeletonWrapper}>
            {[0, 1, 2, 3, 4].map(i => <SkeletonSongRow key={i} />)}
        </View>;
    } else if (state === RequestStateCode.ERROR) {
        /*
         * 出错态按诊断归属分成四种说法：网络 / 源站 / 插件 / App。
         * 以前一律「出错啦…可能是网络不稳」，用户根本分不清该去重试、换源，还是该查日志。
         */
        return <View style={style.wrapper}>
            <Icon
                name="exclamation-circle"
                size={rpx(72)}
                color={palette.warn}
            />
            <ThemeText fontSize="title">
                {owner ? t(`empty.title.${owner}`) : t("common.error")}
            </ThemeText>
            <ThemeText
                fontSize="subTitle"
                fontColor="textSecondary"
                style={style.errorHint}>
                {owner ? t(`empty.hint.${owner}`) : t("common.errorHint")}
            </ThemeText>
            <TouchableOpacity
                accessibilityRole="button"
                onPress={onRetry}
                style={[style.retryButton, { backgroundColor: palette.accentSoft }]}>
                <ThemeText fontColor="text">{t("common.clickToRetry")}</ThemeText>
            </TouchableOpacity>
        </View>;
    }
    return null;
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    skeletonWrapper: {
        width: "100%",
        paddingHorizontal: rpx(32),
        paddingTop: rpx(16),
    },
    wrapper: {
        width: "100%",
        flex: 1,
        minHeight: rpx(540),
        justifyContent: "center",
        alignItems: "center",
        gap: rpx(36),
    },
    retryButton: {
        minHeight: rpx(88),
        paddingHorizontal: rpx(56),
        borderRadius: rpx(44),
        alignItems: "center",
        justifyContent: "center",
    },
    errorHint: {
        marginTop: rpx(-16),
        paddingHorizontal: rpx(64),
        textAlign: "center",
    },
    }),
);
