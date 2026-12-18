import Text from '@ft/base/appText';
import ThemeText from '@ft/base/themeText';
import i18n, { useI18N } from '@ft/i18n';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import React, { Component, ReactNode, useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';

interface DeviceInfoProps {
    palette: ReturnType<typeof useConceptPalette>;
}

function DeviceInfoSection({ palette }: DeviceInfoProps) {
    const { t } = useI18N();
    const [deviceInfo, setDeviceInfo] = useState({
        appVersion: i18n.t('error.loading'),
        buildNumber: i18n.t('error.loading'),
        systemName: Platform.OS,
        systemVersion: i18n.t('error.loading'),
        deviceModel: i18n.t('error.loading'),
        deviceBrand: i18n.t('error.loading'),
    });

    useEffect(() => {
        const getDeviceInfo = async () => {
            try {
                const [
                    appVersion,
                    buildNumber,
                    systemVersion,
                    deviceModel,
                    brand,
                ] = await Promise.all([
                    DeviceInfo.getVersion(),
                    DeviceInfo.getBuildNumber(),
                    DeviceInfo.getSystemVersion(),
                    DeviceInfo.getModel(),
                    DeviceInfo.getBrand(),
                ]);

                setDeviceInfo({
                    appVersion,
                    buildNumber,
                    systemName: Platform.OS,
                    systemVersion,
                    deviceModel,
                    deviceBrand: brand,
                });
            } catch (error) {
                console.warn('获取设备信息失败:', error);
            }
        };

        getDeviceInfo();
    }, []);
    const systemDisplayName = Platform.OS === 'ios' ? 'iOS' : 'Android';

    return (
        <View
            style={[
                styles.deviceInfoBox,
                {
                    backgroundColor: palette.surface,
                    borderColor: palette.divider,
                },
            ]}
        >
            <ThemeText
                fontSize="subTitle"
                fontWeight="bold"
                style={[styles.deviceInfoTitle, { color: palette.text }]}
            >
                📱 {t('error.deviceInfo')}
            </ThemeText>
            <View style={styles.deviceInfoList}>
                <View style={styles.deviceInfoRow}>
                    <Text
                        style={[
                            styles.deviceInfoLabel,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {t('error.appVersion')}
                    </Text>
                    <Text
                        style={[
                            styles.deviceInfoValue,
                            { color: palette.text },
                        ]}
                    >
                        {deviceInfo.appVersion} ({deviceInfo.buildNumber})
                    </Text>
                </View>
                <View style={styles.deviceInfoRow}>
                    <Text
                        style={[
                            styles.deviceInfoLabel,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {t('error.systemVersion')}
                    </Text>
                    <Text
                        style={[
                            styles.deviceInfoValue,
                            { color: palette.text },
                        ]}
                    >
                        {systemDisplayName} {deviceInfo.systemVersion}
                    </Text>
                </View>
                <View style={styles.deviceInfoRow}>
                    <Text
                        style={[
                            styles.deviceInfoLabel,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {t('error.deviceModel')}
                    </Text>
                    <Text
                        style={[
                            styles.deviceInfoValue,
                            { color: palette.text },
                        ]}
                    >
                        {deviceInfo.deviceBrand} {deviceInfo.deviceModel}
                    </Text>
                </View>
            </View>
        </View>
    );
}

interface ErrorBoundaryProps {
    children: ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
    error: Error | null;
    errorInfo: React.ErrorInfo | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
    constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = {
            hasError: false,
            error: null,
            errorInfo: null,
        };
    }

    static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
        return {
            hasError: true,
            error,
        };
    }

    override componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
        this.setState({
            error,
            errorInfo,
        });

        // 这里可以添加错误日志上报
        console.error('ErrorBoundary caught an error:', error, errorInfo);
    }

    override render() {
        if (this.state.hasError) {
            return (
                <ErrorFallback
                    error={this.state.error}
                    errorInfo={this.state.errorInfo}
                />
            );
        }

        return this.props.children;
    }
}

interface ErrorFallbackProps {
    error: Error | null;
    errorInfo: React.ErrorInfo | null;
}

function ErrorFallback({ error, errorInfo }: ErrorFallbackProps) {
    const palette = useConceptPalette();
    const { t } = useI18N();

    return (
        <View style={[styles.container, { backgroundColor: palette.surface }]}>
            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                {/* 错误标题 */}
                <View style={styles.header}>
                    <ThemeText
                        fontSize="title"
                        fontWeight="bold"
                        style={[styles.title, { color: palette.text }]}
                    >
                        🙈 {t('error.title')}
                    </ThemeText>
                </View>

                {/* 设备信息 */}
                <DeviceInfoSection palette={palette} />

                {/* 错误详情 */}
                <View
                    style={[
                        styles.errorBox,
                        {
                            backgroundColor: palette.surface,
                            borderColor: palette.divider,
                        },
                    ]}
                >
                    <ThemeText
                        fontSize="subTitle"
                        fontWeight="bold"
                        style={[styles.errorTitle, { color: palette.text }]}
                    >
                        🐛 {t('error.details')}
                    </ThemeText>
                    <Text
                        style={[
                            styles.errorText,
                            { color: palette.textSecondary },
                        ]}
                    >
                        {error?.message || t('error.unknown')}
                    </Text>
                    {error?.stack && (
                        <ScrollView
                            style={[
                                styles.stackContainer,
                                { backgroundColor: palette.surfaceMuted },
                            ]}
                            showsVerticalScrollIndicator={true}
                            nestedScrollEnabled={true}
                        >
                            <Text
                                style={[
                                    styles.stackText,
                                    { color: palette.textSecondary },
                                ]}
                            >
                                {error.stack}
                            </Text>
                        </ScrollView>
                    )}
                </View>

                {/* 组件堆栈信息 */}
                {errorInfo?.componentStack && (
                    <View
                        style={[
                            styles.errorBox,
                            {
                                backgroundColor: palette.surface,
                                borderColor: palette.divider,
                            },
                        ]}
                    >
                        <ThemeText
                            fontSize="subTitle"
                            fontWeight="bold"
                            style={[styles.errorTitle, { color: palette.text }]}
                        >
                            📍 {t('error.componentStack')}
                        </ThemeText>
                        <ScrollView
                            style={[
                                styles.stackContainer,
                                { backgroundColor: palette.surfaceMuted },
                            ]}
                            showsVerticalScrollIndicator={true}
                            nestedScrollEnabled={true}
                        >
                            <Text
                                style={[
                                    styles.stackText,
                                    { color: palette.textSecondary },
                                ]}
                            >
                                {errorInfo.componentStack}
                            </Text>
                        </ScrollView>
                    </View>
                )}

                {/* 反馈建议 */}
                <View style={styles.feedbackSection}>
                    <ThemeText
                        fontSize="subTitle"
                        fontWeight="bold"
                        style={[styles.feedbackTitle, { color: palette.text }]}
                    >
                        💌 {t('error.feedback')}
                    </ThemeText>

                    <View style={styles.feedbackOptions}>
                        {/* GitHub Issue */}
                        <View
                            style={[
                                styles.feedbackItem,
                                {
                                    backgroundColor: palette.surface,
                                    borderColor: palette.divider,
                                },
                            ]}
                        >
                            <ThemeText
                                fontSize="content"
                                fontWeight="medium"
                                style={[
                                    styles.feedbackLabel,
                                    { color: palette.text },
                                ]}
                            >
                                📝 {t('error.issuesLabel')}
                            </ThemeText>
                            <ThemeText
                                fontSize="content"
                                style={[
                                    styles.link,
                                    { color: palette.textSecondary },
                                ]}
                            >
                                {t('error.issuesLocal')}
                            </ThemeText>
                            <ThemeText
                                fontSize="description"
                                style={[
                                    styles.feedbackHint,
                                    { color: palette.textSecondary },
                                ]}
                            >
                                {t('error.issuesHint')}
                            </ThemeText>
                        </View>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            flex: 1,
        },
        scrollView: {
            flex: 1,
        },
        scrollContent: {
            padding: rpx(32),
            paddingBottom: rpx(60),
        },
        header: {
            alignItems: 'center',
            marginBottom: rpx(48),
            paddingTop: rpx(40),
        },
        title: {
            textAlign: 'center',
            marginBottom: rpx(16),
        },
        subtitle: {
            textAlign: 'center',
            lineHeight: rpx(40),
        },
        deviceInfoBox: {
            borderRadius: rpx(16),
            borderWidth: rpx(2),
            padding: rpx(24),
            marginBottom: rpx(24),
        },
        deviceInfoTitle: {
            marginBottom: rpx(16),
        },
        deviceInfoList: {
            gap: rpx(12),
        },
        deviceInfoRow: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
        },
        deviceInfoLabel: {
            fontSize: rpx(28),
            flex: 1,
        },
        deviceInfoValue: {
            fontSize: rpx(28),
            flex: 2,
            textAlign: 'right',
            fontWeight: '500',
        },
        errorBox: {
            borderRadius: rpx(16),
            borderWidth: rpx(2),
            padding: rpx(24),
            marginBottom: rpx(24),
        },
        errorTitle: {
            marginBottom: rpx(16),
        },
        errorText: {
            lineHeight: rpx(36),
            marginBottom: rpx(16),
        },
        stackContainer: {
            maxHeight: rpx(300),
            borderRadius: rpx(8),
            padding: rpx(16),
        },
        stackText: {
            fontSize: rpx(24),
            fontFamily: 'monospace',
            lineHeight: rpx(32),
        },
        feedbackSection: {
            marginBottom: rpx(48),
        },
        feedbackTitle: {
            marginBottom: rpx(24),
            textAlign: 'center',
        },
        feedbackOptions: {
            gap: rpx(24),
        },
        feedbackItem: {
            borderRadius: rpx(16),
            borderWidth: rpx(2),
            padding: rpx(24),
        },
        feedbackLabel: {
            marginBottom: rpx(16),
        },
        feedbackHint: {
            marginTop: rpx(12),
            fontStyle: 'italic',
        },
        link: {
            lineHeight: rpx(36),
        },
        bottomTip: {
            alignItems: 'center',
            paddingVertical: rpx(24),
        },
        tipText: {
            textAlign: 'center',
            fontStyle: 'italic',
        },
    }),
);

export default ErrorBoundary;
