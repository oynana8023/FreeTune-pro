import i18n from "@ft/i18n";
import { Linking } from "react-native";

import Toast from "./toast";

export default async function (url: string) {
    try {
        await Linking.canOpenURL(url);
        return Linking.openURL(url);
    } catch {
        Toast.warn(i18n.t("toast.openUrlFail"));
    }
}
