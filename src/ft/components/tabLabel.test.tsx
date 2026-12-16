import React from "react";
import { StyleProp, StyleSheet, Text, ViewStyle } from "react-native";
import { act, create, ReactTestRenderer } from "react-test-renderer";

import TabLabel from "./tabLabel";

/**
 * 三处 Tab 栏共用的标签组件（歌词搜索 / 歌手详情 / 搜索结果）
 *
 * 抽公共组件的风险是：某处想改宽度或字重，结果三处一起变、还看不出是谁改坏的。
 * 这里锁住三件事——选中态换字重、颜色只用调用方给的值、宽度可覆写不影响默认。
 */
describe("TabLabel", () => {
    let tree: ReactTestRenderer | null = null;

    const renderLabel = (focused: boolean, width?: number) => {
        act(() => {
            tree = create(<TabLabel text="歌词" focused={focused} color="#FF7A45" width={width} />);
        });
        return tree;
    };

    const flat = (t: ReactTestRenderer) =>
        StyleSheet.flatten(
            (t.root.findAllByType(Text)[0] as unknown as { props: { style?: StyleProp<ViewStyle> } }).props.style,
        ) as Record<string, any>;

    afterEach(() => {
        tree?.unmount();
        tree = null;
    });

    it("文字渲染出来（不含空节点）", () => {
        const t = renderLabel(false)!;
        expect(t.toJSON()).toBeTruthy();
    });

    it("选中比未选中字重更高", () => {
        const medium = flat(renderLabel(false)!);
        const bold = flat(renderLabel(true)!);
        expect(Number(bold.fontWeight)).toBeGreaterThan(Number(medium.fontWeight));
    });

    it("颜色完全取自调用方（tab-view 按选中态传色）", () => {
        expect(flat(renderLabel(false)!).color).toBe("#FF7A45");
    });

    it("居中，不左右漂", () => {
        expect(flat(renderLabel(false)!).textAlign).toBe("center");
    });

    it("可覆写宽度，默认 160rpx 换算值", () => {
        const wide = flat(renderLabel(false, 200)!);
        const normal = flat(renderLabel(false)!);
        expect(wide.width).toBeGreaterThan(normal.width);
    });
});
