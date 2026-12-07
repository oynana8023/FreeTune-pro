import Icon from "@ft/base/icon";
import usePlayerForeground from "@ft/pages/musicDetail/hooks/usePlayerForeground";
import { iconSizeConst } from "@ft/tokens/uiConst";
import React from "react";

import MusicSheet, { useFavorite } from "@/compat/musicSheet";
import { useCurrentMusic } from "@/compat/trackPlayer";




export default function () {
    const musicItem = useCurrentMusic();
    const fg = usePlayerForeground();

    const isFavorite = useFavorite(musicItem);

    return isFavorite ? (
        <Icon
            name="heart"
            size={iconSizeConst.normal}
            color={fg.accent}
            onPress={() => {
                if (!musicItem) {
                    return;
                }
                MusicSheet.removeMusic(MusicSheet.defaultSheet.id, musicItem);
            }}
        />
    ) : (
        <Icon
            name="heart-outline"
            size={iconSizeConst.normal}
            color={fg.primary}
            onPress={() => {
                if (musicItem) {
                    MusicSheet.addMusic(MusicSheet.defaultSheet.id, musicItem);
                }
            }}
        />
    );
}
