import Divider from "@ft/base/divider";
import PanelBase from "@ft/components/panels/base/panelBase";
import { vh } from "@ft/utils/rpx";
import React from "react";

import Body from "./body";
import Header from "./header";

export default function () {
    return (
        <PanelBase
            height={vh(80)}
            keyboardAvoidBehavior="none"
            renderBody={loading => (
                <>
                    <Header />
                    <Divider />
                    <Body loading={loading} />
                </>
            )}
        />
    );
}
