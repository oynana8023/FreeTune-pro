import Icon, { IIconName } from '@ft/base/icon';
import ListItem from '@ft/base/listItem';
import ThemeText from '@ft/base/themeText';
import Tip from '@ft/base/tip';
import useOrientation from '@ft/hooks/useOrientation';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { iconSizeConst } from '@ft/tokens/uiConst';
import rpx, { vmax, vmin } from '@ft/utils/rpx';
import React, { useEffect, useMemo, useRef } from 'react';
import { FlatList } from 'react-native-gesture-handler';

import { hideDialog } from '../useDialog';

import Dialog from './base';

interface IKV<T extends string | number = string | number> {
    label: string;
    value: T;
    icon?: IIconName;
}

interface IRadioDialogProps<T extends string | number = string | number> {
    title: string;
    tip?: string;
    content: Array<T | IKV<T>>;
    defaultSelected?: T;
    onOk?: (value: T) => void;
}

function isObject(v: string | number | IKV): v is IKV {
    return !(typeof v === 'string' || typeof v === 'number');
}

export default function RadioDialog(props: IRadioDialogProps) {
    const { title, content, onOk, defaultSelected, tip } = props;
    const orientation = useOrientation();
    const palette = useConceptPalette();
    const ref = useRef<FlatList | null>(null);

    const defaultSelectedIndex = useMemo(() => {
        return content.findIndex(item => {
            if (isObject(item)) {
                return item.value === defaultSelected;
            }
            return item === defaultSelected;
        });
    }, [content, defaultSelected]);

    useEffect(() => {
        if (ref.current && defaultSelectedIndex - 3 >= 0) {
            ref.current.scrollToIndex({
                index: defaultSelectedIndex - 3,
                animated: false,
            });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps -- 上游按需裁剪依赖以控制重取时机；补齐需真机回归
    }, []);

    return (
        <Dialog onDismiss={hideDialog}>
            <Dialog.Title containerStyle={{ gap: rpx(8) }}>
                <>
                    <ThemeText
                        fontSize="title"
                        fontWeight="bold"
                        numberOfLines={1}
                    >
                        {title}
                    </ThemeText>

                    {tip ? (
                        <Tip content={tip} position="top">
                            <Icon
                                name="question-mark-circle"
                                size={iconSizeConst.light}
                                color={palette.text}
                            />
                        </Tip>
                    ) : null}
                </>
            </Dialog.Title>

            <FlatList
                ref={ref}
                style={{
                    maxHeight:
                        orientation === 'horizontal' ? vmin(60) : vmax(60),
                }}
                data={content}
                getItemLayout={(_, index) => ({
                    length: ListItem.Size.normal,
                    offset: ListItem.Size.normal * index,
                    index,
                })}
                renderItem={({ item }) => {
                    const isConfig = isObject(item);

                    return (
                        <ListItem
                            withHorizontalPadding
                            onPress={() => {
                                if (isConfig) {
                                    onOk?.(item.value);
                                } else {
                                    onOk?.(item);
                                }
                                hideDialog();
                            }}
                            heightType="small"
                        >
                            {isConfig && item.icon ? (
                                <ListItem.ListItemIcon icon={item.icon} />
                            ) : null}
                            <ListItem.Content
                                title={isConfig ? item.label : item}
                            />
                            {defaultSelected !== undefined &&
                            defaultSelected ===
                                (isConfig ? item.value : item) ? (
                                <ListItem.ListItemIcon
                                    icon={'check'}
                                    color={palette.accent}
                                />
                            ) : null}
                        </ListItem>
                    );
                }}
            />
        </Dialog>
    );
}
