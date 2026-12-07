import AppBar from "@ft/base/appBar";
import { SourceExpandButton } from "@ft/base/collapsibleSourceTab";
import ConceptBackground from "@ft/base/conceptBackground";
import HorizontalSafeAreaView from "@ft/base/horizontalSafeAreaView";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import { useI18N } from "@ft/i18n";
import globalStyle from "@ft/tokens/globalStyle";
import React, { useState } from "react";

import TopListBody from "./components/topListBody";


export default function TopList() {
    const { t } = useI18N();
    // 音源列表默认折叠；标题栏右侧箭头控制展开/收起
    const [sourceExpanded, setSourceExpanded] = useState(false);

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <AppBar
                withStatusBar
                actionComponent={
                    <SourceExpandButton
                        expanded={sourceExpanded}
                        onPress={() => setSourceExpanded(v => !v)}
                    />
                }>
                {t("topList.title")}
            </AppBar>
            <HorizontalSafeAreaView style={globalStyle.flex1}>
                <TopListBody
                    expanded={sourceExpanded}
                    onExpandedChange={setSourceExpanded}
                />
            </HorizontalSafeAreaView>
            <MusicBar />
        </VerticalSafeAreaView>
    );
}
