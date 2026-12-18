import Text from '@ft/base/appText';
import usePlayerForeground from '@ft/pages/musicDetail/hooks/usePlayerForeground';
import { fontSizeConst } from '@ft/tokens/uiConst';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import timeformat from '@ft/utils/timeformat';
import React from 'react';
import { StyleSheet } from 'react-native';

import { useProgress } from '@/compat/trackPlayer';

export default function DraggingTime(props: { time: number }) {
    const progress = useProgress();
    const fg = usePlayerForeground();

    return (
        <Text
            style={[
                style.draggingTimeText,
                { color: fg.primary, backgroundColor: fg.glassBg },
            ]}
        >
            {timeformat(
                Math.max(Math.min(props.time, progress.duration ?? 0), 0),
            )}
        </Text>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        draggingTimeText: {
            paddingHorizontal: rpx(8),
            paddingVertical: rpx(6),
            borderRadius: rpx(12),
            fontSize: fontSizeConst.description,
        },
    }),
);
