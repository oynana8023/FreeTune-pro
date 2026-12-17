/**
 * 备份与恢复设置页
 *
 * 全量走引擎 `core/backup`（v2 信封）：分段快照、分段恢复、逐段汇报。
 * 旧 `@ft/core/backup` 的 v1 私有格式已废弃——它只认「歌单 + 插件」两段，
 * 与引擎的收藏/元数据/设置四段口径不一致，且恢复失败只能吞成一句 Toast。
 * 恢复完成后统一跳「恢复结果页」，把每段的成功计数与失败原因如实摊开。
 */
import { copyFile, unlink } from '@dr.pogodin/react-native-fs';
import ListItem, { ListItemHeader } from '@ft/base/listItem';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { showPanel } from '@ft/components/panels/usePanel';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate } from '@ft/router';
import { ResumeMode } from '@ft/tokens/commonConst';
import { errorLog } from '@ft/utils/log';
import Toast from '@ft/utils/toast';
import { getDocumentAsync } from 'expo-document-picker';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import Config, { useAppConfig } from '@/compat/appConfig';
import { backup } from '@/core/backup';

import type { BackupRestoreMode, ParsedBackup } from '@/core/backup';

/** 解析结果的失败分支（含 tooLarge / invalidUrl 两种来源级失败） */
type ParseFailure = Extract<
    Awaited<ReturnType<typeof backup.parseBackupFromUrl>>,
    { ok: false }
>;

/** 旧三档恢复模式 → 引擎两档：`overwrite-default` 与 `overwrite` 在 v2 里语义相同 */
function toRestoreMode(mode: ResumeMode | undefined): BackupRestoreMode {
    return mode === ResumeMode.Append ? 'append' : 'overwrite';
}

export default function BackupSetting() {
    const { t } = useI18N();
    const navigate = useNavigate();

    const resumeMode = useAppConfig('backup.resumeMode');
    const webdavUrl = useAppConfig('webdav.url');
    const webdavUsername = useAppConfig('webdav.username');
    const webdavPassword = useAppConfig('webdav.password');

    /** 解析失败四种原因各给一句人话，不把引擎码直接甩给用户 */
    const explainParseFailure = (result: ParseFailure) => {
        switch (result.reason) {
            case 'tooLarge':
                return t('backupAndResume.parseFailure.tooLarge');
            case 'invalidUrl':
                return t('backupAndResume.parseFailure.invalidUrl');
            case 'notBackup':
                return t('backupAndResume.parseFailure.notBackup');
            case 'corrupt':
            default:
                return t('backupAndResume.parseFailure.corrupt');
        }
    };

    /** 恢复共用的执行体：解析好的备份 → 引擎恢复 → 结果页 */
    const runRestore = (parsed: ParsedBackup) =>
        new Promise<boolean>(resolve => {
            showDialog('LoadingDialog', {
                title: t('backupAndResume.resuming'),
                loadingText: t('backupAndResume.resuming'),
                task: () =>
                    backup.restoreBackup(parsed, {
                        mode: toRestoreMode(resumeMode as ResumeMode),
                    }),
                onResolve(result: any, hideDialog: () => void) {
                    hideDialog();
                    resolve(true);
                    navigate(ROUTE_PATH.RESTORE_RESULT, { result });
                },
                onCancel(hideDialog: () => void) {
                    hideDialog();
                    resolve(false);
                },
                onReject(reason: unknown, hideDialog: () => void) {
                    hideDialog();
                    resolve(false);
                    Toast.warn(
                        t('toast.resumeFail', {
                            reason:
                                (reason as Error | undefined)?.message ??
                                reason,
                        }),
                    );
                },
            });
        });

    const onBackupToLocal = async () => {
        navigate(ROUTE_PATH.FILE_SELECTOR, {
            fileType: 'folder',
            multi: false,
            actionText: t('backupAndResume.beginBackup'),
            async onAction(selectedFiles) {
                const folder = selectedFiles[0]?.path;
                if (!folder) {
                    return false;
                }
                const dest = `${folder}${
                    folder.endsWith('/') ? '' : '/'
                }FreeTuneBackup.json`;
                return new Promise(resolve => {
                    showDialog('LoadingDialog', {
                        title: t('backupAndResume.backupDialogTitle'),
                        loadingText: t('backupAndResume.backuping'),
                        async task() {
                            // 先写引擎私有临时文件（流式，不整份进内存），再拷到用户选的目录
                            const file = await backup.createBackupFile();
                            try {
                                await copyFile(file.path, dest);
                            } finally {
                                unlink(file.path).catch(() => undefined);
                            }
                            return file;
                        },
                        onResolve(file: any, hideDialog: () => void) {
                            hideDialog();
                            resolve(true);
                            if (file.exceedsInteropGuarantee) {
                                Toast.warn(t('backupAndResume.exceedsInterop'));
                            } else {
                                Toast.success(t('toast.backupSuccess'));
                            }
                        },
                        onCancel(hideDialog: () => void) {
                            hideDialog();
                            resolve(false);
                        },
                        onReject(reason: unknown, hideDialog: () => void) {
                            hideDialog();
                            resolve(false);
                            Toast.warn(
                                t('toast.backupFail', {
                                    reason:
                                        (reason as Error | undefined)
                                            ?.message ?? reason,
                                }),
                            );
                        },
                    });
                });
            },
        });
    };

    async function onResumeFromLocal() {
        try {
            const pickResult = await getDocumentAsync({
                copyToCacheDirectory: true,
                type: 'application/json',
            });
            if (pickResult.canceled) {
                return;
            }
            const pickedUri = pickResult.assets?.[0]?.uri;
            if (!pickedUri) {
                return;
            }
            // 先查大小再读：超大文件在这里就被拦下，不必等解析到一半把内存吃满
            const parsed = await backup.parseBackupFile(pickedUri);
            if (parsed.ok === false) {
                Toast.warn(explainParseFailure(parsed));
                return;
            }
            await runRestore(parsed);
        } catch (e: unknown) {
            errorLog('恢复失败', e);
            Toast.warn(
                t('toast.resumeFail', {
                    reason: (e as Error | undefined)?.message ?? e,
                }),
            );
        }
    }

    async function onResumeFromUrl() {
        showPanel('SimpleInput', {
            title: t('backupAndResume.resumeFromUrlDialogTitle'),
            placeholder: t('backupAndResume.resumeFromUrlDialogPlaceHolder'),
            maxLength: 1024,
            async onOk(text: string, closePanel: () => void) {
                try {
                    const parsed = await backup.parseBackupFromUrl(text.trim());
                    if (parsed.ok === false) {
                        Toast.warn(explainParseFailure(parsed));
                        return;
                    }
                    closePanel();
                    await runRestore(parsed);
                } catch (e: unknown) {
                    Toast.warn(
                        t('toast.resumeFail', {
                            reason: (e as Error | undefined)?.message ?? e,
                        }),
                    );
                }
            },
        });
    }

    async function onResumeFromWebdav() {
        if (!(webdavUsername && webdavPassword && webdavUrl)) {
            Toast.warn(t('toast.resumePreCheckFailed'));
            return;
        }
        try {
            const parsed = await backup.parseBackupFromWebdav();
            if (parsed.ok === false) {
                Toast.warn(explainParseFailure(parsed));
                return;
            }
            await runRestore(parsed);
        } catch (e: unknown) {
            Toast.warn(
                t('toast.resumeFail', {
                    reason: (e as Error | undefined)?.message ?? e,
                }),
            );
        }
    }

    async function onBackupToWebdav() {
        if (!(webdavUsername && webdavPassword && webdavUrl)) {
            Toast.warn(t('toast.resumePreCheckFailed'));
            return;
        }
        showDialog('LoadingDialog', {
            title: t('backupAndResume.backupDialogTitle'),
            loadingText: t('backupAndResume.backuping'),
            task: () => backup.exportBackupToWebdav(),
            onResolve(result: any, hideDialog: () => void) {
                hideDialog();
                if (result.exceedsInteropGuarantee) {
                    Toast.warn(t('backupAndResume.exceedsInterop'));
                } else {
                    Toast.success(t('toast.backupSuccess'));
                }
            },
            onCancel(hideDialog: () => void) {
                hideDialog();
            },
            onReject(reason: unknown, hideDialog: () => void) {
                hideDialog();
                Toast.warn(
                    t('toast.backupFail', {
                        reason:
                            (reason as Error | undefined)?.message ?? reason,
                    }),
                );
            },
        });
    }

    return (
        <ScrollView style={style.wrapper}>
            <ListItemHeader>{t('sidebar.backupAndResume')}</ListItemHeader>

            <ListItem
                withHorizontalPadding
                onPress={() => {
                    showDialog('RadioDialog', {
                        title: t('backupAndResume.setResumeMode'),
                        content: [
                            {
                                label: t(
                                    ('backupAndResume.resumeMode.' +
                                        ResumeMode.Append) as any,
                                ),
                                value: ResumeMode.Append,
                            },
                            {
                                label: t(
                                    ('backupAndResume.resumeMode.' +
                                        ResumeMode.OverwriteDefault) as any,
                                ),
                                value: ResumeMode.OverwriteDefault,
                            },
                            {
                                label: t(
                                    ('backupAndResume.resumeMode.' +
                                        ResumeMode.Overwrite) as any,
                                ),
                                value: ResumeMode.Overwrite,
                            },
                        ],
                        onOk(value: string | number) {
                            Config.setConfig('backup.resumeMode', value as any);
                        },
                    });
                }}
            >
                <ListItem.Content title={t('backupAndResume.resumeMode')} />
                <ListItem.ListItemText>
                    {t(
                        ('backupAndResume.resumeMode.' +
                            ((resumeMode as ResumeMode) ||
                                ResumeMode.Append)) as any,
                    )}
                </ListItem.ListItemText>
            </ListItem>
            <ThemeText style={style.hint}>
                {t('backupAndResume.resumeModeHint')}
            </ThemeText>

            <ListItemHeader>{t('backupAndResume.localBackup')}</ListItemHeader>
            <ListItem withHorizontalPadding onPress={onBackupToLocal}>
                <ListItem.Content title={t('backupAndResume.backupToLocal')} />
            </ListItem>
            <ListItem withHorizontalPadding onPress={onResumeFromLocal}>
                <ListItem.Content
                    title={t('backupAndResume.resumeFromLocalFile')}
                />
            </ListItem>
            <ListItem withHorizontalPadding onPress={onResumeFromUrl}>
                <ListItem.Content
                    title={t('backupAndResume.resumeFromUrlDialogTitle')}
                />
            </ListItem>
            <ListItemHeader>Webdav</ListItemHeader>
            <ListItem
                withHorizontalPadding
                onPress={() => {
                    showPanel('SetUserVariables', {
                        title: t('backupAndResume.webdavSettings'),
                        initValues: {
                            url: webdavUrl ?? '',
                            username: webdavUsername ?? '',
                            password: webdavPassword ?? '',
                        },
                        variables: [
                            {
                                key: 'url',
                                name: 'URL',
                                hint: t('backupAndResume.webdavUrl'),
                            },
                            {
                                key: 'username',
                                name: t('common.username'),
                            },
                            {
                                key: 'password',
                                name: t('common.password'),
                            },
                        ],
                        onOk(
                            values: Record<string, string>,
                            closePanel: () => void,
                        ) {
                            Config.setConfig('webdav.url', values?.url);
                            Config.setConfig(
                                'webdav.username',
                                values?.username,
                            );
                            Config.setConfig(
                                'webdav.password',
                                values?.password,
                            );

                            Toast.success(t('toast.saveSuccess'));
                            closePanel();
                        },
                    });
                }}
            >
                <ListItem.Content title={t('backupAndResume.webdavSettings')} />
            </ListItem>
            <ListItem withHorizontalPadding onPress={onBackupToWebdav}>
                <ListItem.Content title={t('backupAndResume.backupToWebdav')} />
            </ListItem>
            <ListItem withHorizontalPadding onPress={onResumeFromWebdav}>
                <ListItem.Content
                    title={t('backupAndResume.resumeFromWebdav')}
                />
            </ListItem>
        </ScrollView>
    );
}

const style = StyleSheet.create({
    wrapper: {
        width: '100%',
        flex: 1,
    },
    hint: {
        paddingHorizontal: 24,
        paddingTop: 8,
        paddingBottom: 12,
        fontSize: 12,
        opacity: 0.6,
    },
});
