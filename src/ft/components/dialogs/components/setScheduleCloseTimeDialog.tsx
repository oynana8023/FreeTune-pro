import Input from '@ft/base/input';
import ThemeText from '@ft/base/themeText';
import { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SLEEP_TIMER_MAX_MINUTES, sleepTimer } from '@/core/sleepTimer';

import { hideDialog } from '../useDialog';

import Dialog from './base';

interface ISetScheduleCloseTimeDialogProps {
    onOk?: (minutes: number) => void;
}

export default function SetScheduleCloseTimeDialog(
    props: ISetScheduleCloseTimeDialogProps,
) {
    const { onOk } = props;
    const [timeInput, setTimeInput] = useState('');

    const palette = useConceptPalette();
    const { t } = useI18N();

    // Get last custom time as placeholder
    const lastCustomTime = sleepTimer.getLastCustomMinutes();
    const placeholder = lastCustomTime ? String(lastCustomTime) : '';

    const handleConfirm = () => {
        let minutes = 0;

        if (timeInput.trim()) {
            minutes = parseInt(timeInput.trim(), 10);
        } else if (placeholder) {
            minutes = parseInt(placeholder, 10);
        }

        // Validate input：非法值给出明确提示，避免"点了没反应"
        if (
            isNaN(minutes) ||
            minutes <= 0 ||
            minutes > SLEEP_TIMER_MAX_MINUTES
        ) {
            Toast.warn(t('dialog.setScheduleCloseTime.hint'));
            return;
        }

        // Save to persistent storage
        sleepTimer.rememberCustomMinutes(minutes);

        onOk?.(minutes);
        hideDialog();
    };

    const inputStyles = {
        backgroundColor: palette.surfaceMuted,
        borderColor: palette.divider,
        color: palette.text,
    };

    const containerStyles = {
        backgroundColor: palette.surfacePanel,
    };

    return (
        <Dialog onDismiss={hideDialog}>
            <Dialog.Title>
                {t('dialog.setScheduleCloseTime.title')}
            </Dialog.Title>
            <Dialog.Content style={[style.dialogContent, containerStyles]}>
                <View style={style.inputSection}>
                    <View style={style.inputRow}>
                        <View
                            style={[
                                style.inputContainer,
                                {
                                    borderColor: palette.divider,
                                    backgroundColor: palette.surfaceMuted,
                                },
                            ]}
                        >
                            <Input
                                hasHorizontalPadding={false}
                                style={[style.textInput, inputStyles]}
                                value={timeInput}
                                onChangeText={text => {
                                    // Only allow numbers
                                    const numericText = text.replace(
                                        /[^0-9]/g,
                                        '',
                                    );
                                    // 最多 3 位（上限 720 分钟 = 12 小时）
                                    if (numericText.length <= 3) {
                                        setTimeInput(numericText);
                                    }
                                }}
                                placeholder={
                                    placeholder ||
                                    t('dialog.setScheduleCloseTime.placeholder')
                                }
                                placeholderTextColor={palette.textTertiary}
                                keyboardType="numeric"
                                maxLength={3}
                            />
                        </View>
                        <View style={style.unitContainer}>
                            <ThemeText
                                style={style.unitText}
                                fontColor="textSecondary"
                            >
                                {t('dialog.setScheduleCloseTime.unit')}
                            </ThemeText>
                        </View>
                    </View>
                    <View style={style.hintContainer}>
                        <ThemeText
                            style={style.hintText}
                            fontSize="subTitle"
                            fontColor="textSecondary"
                        >
                            {t('dialog.setScheduleCloseTime.hint')}
                        </ThemeText>
                    </View>
                </View>
            </Dialog.Content>
            <Dialog.Actions
                actions={[
                    {
                        type: 'normal',
                        title: t('common.cancel'),
                        onPress() {
                            hideDialog();
                        },
                    },
                    {
                        type: 'primary',
                        title: t('common.confirm'),
                        onPress: handleConfirm,
                    },
                ]}
            />
        </Dialog>
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        dialogContent: {
            paddingHorizontal: rpx(24),
            paddingVertical: rpx(20),
            borderRadius: rpx(12),
        },
        inputSection: {
            marginBottom: rpx(8),
        },
        inputRow: {
            flexDirection: 'row',
            alignItems: 'center',
            marginBottom: rpx(16),
        },
        inputContainer: {
            flex: 1,
            borderWidth: rpx(2),
            borderRadius: rpx(8),
            paddingHorizontal: rpx(16),
            paddingVertical: rpx(4),
            minHeight: rpx(72),
            justifyContent: 'center',
            shadowOffset: {
                width: 0,
                height: rpx(2),
            },
            shadowOpacity: 0.1,
            shadowRadius: rpx(4),
            elevation: 2,
        },
        textInput: {
            fontSize: rpx(28),
            includeFontPadding: false,
            paddingVertical: rpx(12),
            borderWidth: 0,
            backgroundColor: 'transparent',
            textAlign: 'center',
        },
        unitContainer: {
            marginLeft: rpx(16),
            paddingHorizontal: rpx(8),
        },
        unitText: {
            fontSize: rpx(28),
            fontWeight: '500',
        },
        hintContainer: {
            paddingHorizontal: rpx(4),
        },
        hintText: {
            lineHeight: rpx(32),
            textAlign: 'center',
        },
    }),
);
