import TypeTag from "@ft/base/typeTag";
import { hidePanel, showPanel } from "@ft/components/panels/usePanel";
import { useI18N } from "@ft/i18n";
import useRecommendList from "@ft/pages/recommendSheets/hooks/useRecommendListTags";
import globalStyle from "@ft/tokens/globalStyle";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import { normalizeSheetTags } from "@ft/utils/sheetTags";
import React, { memo, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";


import SheetList from "./sheetList";


interface IProps {
    hash: string;
}


function SheetBody(props: IProps) {
    const { hash } = props;

    const { t } = useI18N();

    const defaultTag: ICommon.IUnique = useMemo(() => ({
        title: t("common.default"),
        id: "",
    }), [t]);

    // 选中的tag
    const [selectedTag, setSelectedTag] = useState<ICommon.IUnique>(defaultTag);

    // 第一个tag
    const [firstTag, setFirstTag] = useState<ICommon.IUnique>(defaultTag);

    // 所有tag（音源可能返回扁平数组或分组，统一归一化后再用）
    const rawTags = useRecommendList(hash);
    const tags = useMemo(() => normalizeSheetTags(rawTags), [rawTags]);

    /*
     * 首屏默认值是「默认」（id 为空），标签异步回来后必须切到真正的第一个标签。
     * 之前 firstTag 永远停在默认值：按钮显示「默认」，请求带的 tag.id 是空串，
     * 插件按 id 解析失败直接返回空数组 —— 页面就是一块「什么都没有」的白板。
     */
    useEffect(() => {
        if (selectedTag.id !== "") {
            return;
        }
        const first = tags.pinned[0] ?? tags.flat[0];
        if (first) {
            setSelectedTag(first as unknown as ICommon.IUnique);
            setFirstTag(first as unknown as ICommon.IUnique);
        }
    }, [tags, selectedTag.id]);

    return (
        <View style={globalStyle.fwflex1}>
            <ScrollView
                style={style.headerWrapper}
                contentContainerStyle={style.header}
                showsHorizontalScrollIndicator={false}
                horizontal>
                <TypeTag
                    title={firstTag.title}
                    selected={selectedTag.id === firstTag.id}
                    onPress={() => {
                        // 拉起浮层
                        showPanel("SheetTags", {
                            tags: tags.flat as any,
                            onTagPressed(tag: ICommon.IUnique) {
                                setSelectedTag(tag);
                                setFirstTag(tag);
                                hidePanel();
                            },
                        });
                    }}
                />
                {tags.pinned.map(_ => (
                    <TypeTag
                        key={`pinned-${_.id}`}
                        title={_?.title ?? ""}
                        selected={selectedTag.id === _.id}
                        onPress={() => {
                            setSelectedTag(_ as unknown as ICommon.IUnique);
                        }}
                    />
                ))}
            </ScrollView>
            <SheetList tag={selectedTag} pluginHash={hash} />
        </View>
    );
}

export default memo(SheetBody, (prev, curr) => prev.hash === curr.hash);

const style = responsiveStyles(() =>
    StyleSheet.create({
    headerWrapper: {
        height: rpx(100),
        flexGrow: 0,
    },
    header: {
        height: rpx(100),
        alignItems: "center",
    },
    }),
);
