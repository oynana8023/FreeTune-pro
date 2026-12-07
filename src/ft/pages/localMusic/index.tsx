import ConceptBackground from "@ft/base/conceptBackground";
import VerticalSafeAreaView from "@ft/base/verticalSafeAreaView";
import globalStyle from "@ft/tokens/globalStyle";
import React from "react";

import MainPage from "./mainPage";

export default function LocalMusic() {
    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <MainPage />
        </VerticalSafeAreaView>
    );
}
