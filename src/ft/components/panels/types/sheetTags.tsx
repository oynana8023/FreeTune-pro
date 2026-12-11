import ThemeText from "@ft/base/themeText";
import TypeTag from "@ft/base/typeTag";
import PanelBase from "@ft/components/panels/base/panelBase";
import PanelHeader from "@ft/components/panels/base/panelHeader";
import { useI18N } from "@ft/i18n";
import rpx, { vh , responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { StyleSheet, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface ISheetTagsProps {
    tags: IMusic.IMusicSheetGroupItem[];
    /** 点击tag */
    onTagPressed: (tag: ICommon.IUnique) => void;
}

export default function SheetTags(props: ISheetTagsProps) {
    const { tags, onTagPressed } = props ?? {};
    // 插件返回的标签组可能缺 data（第三方插件不受控），这里兜底避免整页崩溃
    const safeTags = (tags ?? []).filter(
        group => group && Array.isArray(group.data),
    );
    const i18n = useI18N();

    const safeAreaInsets = useSafeAreaInsets();

    return (
        <PanelBase
            height={vh(70)}
            renderBody={() => (
                <>
                    <PanelHeader title={i18n.t("panel.sheetTags.title")} hideButtons />
                    <ScrollView
                        style={[
                            style.body,
                            { marginBottom: safeAreaInsets.bottom },
                        ]}>
                        <View style={style.groupItem}>
                            <TypeTag
                                // backgroundColor={backgroundColor}
                                title={i18n.t("common.default")}
                                style={[style.tagItem]}
                                onPress={() => {
                                    onTagPressed({
                                        title: i18n.t("common.default"),
                                        id: "",
                                    });
                                }}
                            />
                        </View>
                        {safeTags.map((tagGroupItem, index) => (
                            // 片段本身要带 key，否则 React 会把整组当无 key 子节点告警
                            <React.Fragment
                                key={tagGroupItem.title ?? index}>
                                <View style={style.groupItem}>
                                    {tagGroupItem.title ? (
                                        <ThemeText
                                            fontSize="content"
                                            fontWeight="medium">
                                            {tagGroupItem.title}
                                        </ThemeText>
                                    ) : null}
                                </View>
                                <View style={style.groupItem}>
                                    {tagGroupItem.data.map(_ => (
                                        <TypeTag
                                            key={_.id}
                                            // backgroundColor={backgroundColor}
                                            title={_.title || i18n.t("common.unknownName")}
                                            style={[style.tagItem]}
                                            onPress={() => {
                                                onTagPressed(_);
                                            }}
                                        />
                                    ))}
                                </View>
                            </React.Fragment>
                        ))}
                    </ScrollView>
                </>
            )}
        />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
    header: {
        width: "100%",
        flexDirection: "row",
        padding: rpx(24),
        marginTop: rpx(12),
    },
    body: {
        flex: 1,
        paddingHorizontal: rpx(24),
    },
    item: {
        height: rpx(96),
        justifyContent: "center",
    },
    groupItem: {
        flexDirection: "row",
        paddingVertical: rpx(12),
        flexWrap: "wrap",
    },
    tagItem: {
        marginLeft: 0,
        marginBottom: rpx(20),
    },
    }),
);
