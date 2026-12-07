
import Icon, { IIconName } from "@ft/base/icon";
import usePlayerForeground from "@ft/pages/musicDetail/hooks/usePlayerForeground";
import rpx, { responsiveStyles } from "@ft/utils/rpx";
import React from "react";
import { Pressable, StyleSheet, View } from "react-native";

export interface ISideAction {
    key: string;
    icon: IIconName;
    label: string;
    color?: string;
    onPress: () => void;
}

/**
 * 播放器右侧竖排图标按钮组（暖阳风格）
 *
 * 不用照抄效果图的玻璃拟态白圆盘 + 重阴影——那和本项目「奶油白 + 杏橙」
 * 的暖阳语言冲突。这里用淡杏色圆底 + 暖色图标，与底部控制按钮同一套视觉。
 * 播放页 / 歌词页共用，只传真实存在的功能。
 */
export default function SideActions({
    actions,
    horizontal = false,
}: {
    actions: ISideAction[];
    /** 竖屏播放器用：横排按钮，减少下方空白占位 */
    horizontal?: boolean;
}) {
    const fg = usePlayerForeground();
    // 触控热区不低于 44dp（短边小屏上 rpx(76) 可能不足 44dp）
    const btnSize = Math.max(44, rpx(76));

    return (
        <View style={[styles.group, horizontal && styles.groupRow]}>
            {actions.map(action => (
                <Pressable
                    key={action.key}
                    accessibilityRole="button"
                    accessibilityLabel={action.label}
                    onPress={action.onPress}
                    style={({ pressed }) => [
                        styles.btn,
                        horizontal && styles.btnRow,
                        {
                            width: btnSize,
                            height: btnSize,
                            borderRadius: btnSize / 2,
                            backgroundColor: fg.glassBg,
                            opacity: pressed ? 0.6 : 1,
                        },
                    ]}>
                    <Icon
                        name={action.icon}
                        size={rpx(38)}
                        color={action.color ?? fg.primary}
                    />
                </Pressable>
            ))}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
    group: {
        justifyContent: "center",
        alignItems: "center",
    },
    groupRow: {
        flexDirection: "row",
    },
    btn: {
        width: rpx(76),
        height: rpx(76),
        borderRadius: rpx(38),
        alignItems: "center",
        justifyContent: "center",
        marginBottom: rpx(18),
    },
    btnRow: {
        marginBottom: 0,
        marginLeft: rpx(18),
    },
    }),
);
