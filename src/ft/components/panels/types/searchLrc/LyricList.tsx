import ListEmpty from "@ft/base/listEmpty";
import ListFooter from "@ft/base/listFooter";
import Loading from "@ft/base/loading";
import LyricItem from "@ft/components/mediaItem/LyricItem";
import { hidePanel } from "@ft/components/panels/usePanel";
import lyricManager from "@ft/core/lyricManager";
import { useI18N } from "@ft/i18n";
import { RequestStateCode } from "@ft/tokens/commonConst";
import Toast from "@ft/utils/toast";
import { FlashList } from "@shopify/flash-list";
import React, { memo } from "react";

import TrackPlayer from "@/compat/trackPlayer";



import searchResultStore, { ISearchLyricResult } from "./searchResultStore";


interface ILyricListWrapperProps {
    route: {
        key: string;
        title: string;
    };
}
export default function LyricListWrapper(props: ILyricListWrapperProps) {
    const hash = props.route.key;
    const dataStore = searchResultStore.useValue();
    return <LyricList data={dataStore.data[hash]} />;
}

interface ILyricListProps {
    data?: ISearchLyricResult;
}

function LyricListImpl(props: ILyricListProps) {
    const data = props.data;
    const searchState = data?.state ?? RequestStateCode.IDLE;

    const { t } = useI18N();

    return searchState === RequestStateCode.PENDING_FIRST_PAGE ? (
        <Loading />
    ) : (
        <FlashList
            renderItem={({ item }) => (
                <LyricItem
                    lyricItem={item}
                    onPress={async () => {
                        try {
                            const currentMusic = TrackPlayer.currentMusic;
                            if (!currentMusic) {
                                return;
                            }

                            lyricManager.associateLyric(currentMusic, item);
                            Toast.success(t("panel.searchLrc.toast.settingSuccess"));
                            hidePanel();
                            // 触发刷新歌词
                        } catch {
                            Toast.warn(t("panel.searchLrc.toast.failToSearch"));
                        }
                    }}
                />
            )}
            ListEmptyComponent={<ListEmpty state={searchState} />}
            ListFooterComponent={data?.data?.length ? <ListFooter state={searchState} /> : null}
            data={data?.data}
        />
    );
}

const LyricList = memo(LyricListImpl, (prev, curr) => prev.data === curr.data);
