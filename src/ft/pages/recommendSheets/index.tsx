import AppBar from "@ft/base/appBar";
import { SourceExpandButton } from "@ft/base/collapsibleSourceTab";
import ConceptBackground from "@ft/base/conceptBackground";
import StatusBar from "@ft/base/statusBar";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import MusicBar from "@ft/components/musicBar";
import { useI18N } from "@ft/i18n";
import globalStyle from "@ft/tokens/globalStyle";
import React, { useState } from "react";

import Body from "./components/body";


export default function RecommendSheets() {
    const { t } = useI18N();
    // 音源列表默认折叠；标题栏右侧箭头控制展开/收起
    const [sourceExpanded, setSourceExpanded] = useState(false);

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar
                actionComponent={
                    <SourceExpandButton
                        expanded={sourceExpanded}
                        onPress={() => setSourceExpanded(v => !v)}
                    />
                }>
                {t("recommendSheet.title")}
            </AppBar>
            <Body
                expanded={sourceExpanded}
                onExpandedChange={setSourceExpanded}
            />
            <MusicBar />
        </VerticalSafeAreaView>
    );
}
