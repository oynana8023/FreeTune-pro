import { readdir } from '@dr.pogodin/react-native-fs';
import ListItem from '@ft/base/listItem';
import ThemeSwitch from '@ft/base/switch';
import ThemeText from '@ft/base/themeText';
import { showDialog } from '@ft/components/dialogs/useDialog';
import { showPanel } from '@ft/components/panels/usePanel';
import {
    previewLegacyPurge,
    purgeLegacyStorage,
} from '@ft/core/legacyMigration';
import { useI18N } from '@ft/i18n';
import { ROUTE_PATH, useNavigate, useParams } from '@ft/router';
import { SortType } from '@ft/tokens/commonConst';
import pathConst from '@ft/tokens/pathConst';
import { AppConfigPropertyKey } from '@ft/types/core/config';
import { clearCache, getCacheSize, sizeFormatter } from '@ft/utils/fileUtils';
import { qualityKeys } from '@ft/utils/qualities';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Platform,
    SectionList,
    StyleSheet,
    TouchableOpacity,
    View,
} from 'react-native';
import { FlatList } from 'react-native-gesture-handler';

import Config, { useAppConfig } from '@/compat/appConfig';
import {
    appWidget,
    isAppWidgetSupported,
    useAppWidgetBackgroundStyle,
} from '@/core/appWidget';
import { floatingLyric } from '@/core/floatingLyric';
import { localMusic } from '@/core/localMusic';

function createSwitch(
    title: string,
    changeKey: AppConfigPropertyKey | string,
    value: boolean,
    callback?: (newValue: boolean) => void,
) {
    const onPress = () => {
        if (callback) {
            callback(!value);
        } else {
            Config.setConfig(changeKey, !value);
        }
    };
    return {
        title,
        onPress,
        right: <ThemeSwitch value={value} onValueChange={onPress} />,
    };
}

const createRadio = function (
    title: string,
    changeKey: AppConfigPropertyKey,
    candidates: Array<string | number>,
    value: string | number,
    valueMap?: Record<string | number, string | number>,
    onChange?: (value: string | number) => void,
) {
    const onPress = () => {
        showDialog('RadioDialog', {
            title,
            content: valueMap
                ? candidates.map(_ => ({
                      label: valueMap[_] as string,
                      value: _,
                  }))
                : candidates,
            onOk(val: string | number) {
                Config.setConfig(changeKey, val);
                onChange?.(val);
            },
        });
    };
    return {
        title,
        right: (
            <ThemeText style={styles.centerText}>
                {valueMap ? valueMap[value] : value}
            </ThemeText>
        ),
        onPress,
    };
};

function useCacheSize() {
    const [cacheSize, setCacheSize] = useState({
        music: 0,
        lyric: 0,
        image: 0,
    });

    const refreshCacheSize = useCallback(async () => {
        const [musicCache, lyricCache, imageCache] = await Promise.all([
            getCacheSize('music'),
            getCacheSize('lyric'),
            getCacheSize('image'),
        ]);
        setCacheSize({
            music: musicCache,
            lyric: lyricCache,
            image: imageCache,
        });
    }, []);

    return [cacheSize, refreshCacheSize] as const;
}

export default function BasicSetting() {
    const autoPlayWhenAppStart = useAppConfig('basic.autoPlayWhenAppStart');
    const useCelluarNetworkPlay = useAppConfig('basic.useCelluarNetworkPlay');
    const useCelluarNetworkDownload = useAppConfig(
        'basic.useCelluarNetworkDownload',
    );
    const maxDownload = useAppConfig('basic.maxDownload');
    const clickMusicInSearch = useAppConfig('basic.clickMusicInSearch');
    const clickMusicInAlbum = useAppConfig('basic.clickMusicInAlbum');
    const downloadPath = useAppConfig('basic.downloadPath');
    const notInterrupt = useAppConfig('basic.notInterrupt');
    const tempRemoteDuck = useAppConfig('basic.tempRemoteDuck');
    const tempRemoteDuckVolume = useAppConfig('basic.tempRemoteDuckVolume');
    const autoStopWhenError = useAppConfig('basic.autoStopWhenError');
    const maxCacheSize = useAppConfig('basic.maxCacheSize');
    const defaultPlayQuality = useAppConfig('basic.defaultPlayQuality');
    const playQualityOrder = useAppConfig('basic.playQualityOrder');
    const defaultDownloadQuality = useAppConfig('basic.defaultDownloadQuality');
    const downloadQualityOrder = useAppConfig('basic.downloadQualityOrder');
    const musicDetailAwake = useAppConfig('basic.musicDetailAwake');
    const maxHistoryLen = useAppConfig('basic.maxHistoryLen');
    const autoUpdatePlugin = useAppConfig('basic.autoUpdatePlugin');
    const associateLyricType = useAppConfig('basic.associateLyricType');
    const musicOrderInLocalSheet = useAppConfig('basic.musicOrderInLocalSheet');
    const tryChangeSourceWhenPlayFail = useAppConfig(
        'basic.tryChangeSourceWhenPlayFail',
    );
    const albumFallbackEnabled = useAppConfig('basic.albumFallbackEnabled');
    const sessionLyricEnabled = useAppConfig<boolean>('sessionLyric.enabled');

    const { t } = useI18N();

    const navigate = useNavigate();

    const [cacheSize, refreshCacheSize] = useCacheSize();

    const sectionListRef = useRef<SectionList | null>(null);
    // const titleListRef = useRef<FlatList | null>(null);

    // 高级设置默认折叠，避免小众项淹没常用项
    const [advancedExpanded, setAdvancedExpanded] = useState(false);

    // 从闸门/深链带 anchor 进来：定位到对应那一行（滚动 + 短暂高亮），
    // 让用户不用在长列表里自己找「使用移动网络播放」。
    const { anchor } = useParams<'setting'>();
    const anchorTitle = anchor
        ? (
              {
                  'basic.useCelluarNetworkPlay': t(
                      'basicSettings.useCelluarNetworkPlay',
                  ),
                  'basic.useCelluarNetworkDownload': t(
                      'basicSettings.useCelluarNetworkDownload',
                  ),
              } as Record<string, string | undefined>
          )[anchor]
        : undefined;
    const [highlightTitle, setHighlightTitle] = useState<string | undefined>();

    useEffect(() => {
        refreshCacheSize();
    }, [refreshCacheSize]);

    // anchor 定位：等 SectionList 完成首次布局再滚，滚完高亮 2.5 秒
    useEffect(() => {
        if (!anchorTitle) {
            return;
        }
        const timer = setTimeout(() => {
            const sectionIndex = basicOptions.findIndex(section =>
                section.data.some(item => item.title === anchorTitle),
            );
            if (sectionIndex >= 0) {
                sectionListRef.current?.scrollToLocation({
                    sectionIndex,
                    itemIndex: 0,
                    viewPosition: 0.5,
                    animated: true,
                });
            }
            setHighlightTitle(anchorTitle);
            setTimeout(() => setHighlightTitle(undefined), 2500);
        }, 400);
        return () => clearTimeout(timer);
        // basicOptions 由配置派生，锚点只在进入时用一次
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [anchorTitle]);

    const widgetStyle = useAppWidgetBackgroundStyle();

    // 扫描范围等设置存在 core 引擎里（不进 AppConfig），改完手动回读刷新右侧文案
    const [scanSettings, setScanSettings] = useState(() =>
        localMusic.getScanSettings(),
    );
    const refreshScanSettings = () =>
        setScanSettings({ ...localMusic.getScanSettings() });

    const pickupDirs = (title: string, onPick: (dirs: string[]) => void) => {
        navigate(ROUTE_PATH.FILE_SELECTOR, {
            fileType: 'folder',
            multi: true,
            actionText: title,
            onAction: (files: { path: string }[]) => {
                onPick(files.map(f => f.path));
                return Promise.resolve(true);
            },
        });
    };

    const basicOptions = [
        {
            title: t('basicSettings.common'),
            data: [
                createRadio(
                    t('basicSettings.maxHistoryLength'),
                    'basic.maxHistoryLen',
                    [20, 50, 100, 200, 500],
                    maxHistoryLen ?? 50,
                ),
            ],
        },
        {
            title: t('basicSettings.sheetAndAlbum'),
            data: [
                createRadio(
                    t('basicSettings.clickMusicInSearch'),
                    'basic.clickMusicInSearch',
                    ['playMusic', 'playMusicAndReplace'],
                    clickMusicInSearch ?? 'playMusic',
                    {
                        playMusic: t(
                            'basicSettings.clickMusicInSearch.playMusic',
                        ),
                        playMusicAndReplace: t(
                            'basicSettings.clickMusicInSearch.playMusicAndReplace',
                        ),
                    },
                ),
                createRadio(
                    t('basicSettings.clickMusicInAlbum'),
                    'basic.clickMusicInAlbum',
                    ['playMusic', 'playAlbum'],
                    clickMusicInAlbum ?? 'playAlbum',
                    {
                        playMusic: t(
                            'basicSettings.clickMusicInAlbum.playMusic',
                        ),
                        playAlbum: t(
                            'basicSettings.clickMusicInAlbum.playAlbum',
                        ),
                    },
                ),
                createRadio(
                    t('basicSettings.musicOrderInLocalSheet'),
                    'basic.musicOrderInLocalSheet',
                    [
                        SortType.None,
                        SortType.Title,
                        SortType.Artist,
                        SortType.Album,
                        SortType.Newest,
                        SortType.Oldest,
                    ],
                    musicOrderInLocalSheet ?? SortType.None,
                    {
                        [SortType.None]: t(
                            'basicSettings.musicOrderInLocalSheet.none',
                        ),
                        [SortType.Title]: t(
                            'basicSettings.musicOrderInLocalSheet.title',
                        ),
                        [SortType.Artist]: t(
                            'basicSettings.musicOrderInLocalSheet.artist',
                        ),
                        [SortType.Album]: t(
                            'basicSettings.musicOrderInLocalSheet.album',
                        ),
                        [SortType.Newest]: t(
                            'basicSettings.musicOrderInLocalSheet.newest',
                        ),
                        [SortType.Oldest]: t(
                            'basicSettings.musicOrderInLocalSheet.oldest',
                        ),
                    },
                ),
            ],
        },
        {
            title: t('basicSettings.localLibrary'),
            data: [
                {
                    title: t('basicSettings.scanRange'),
                    right:
                        scanSettings.mode === 'all'
                            ? t('basicSettings.scanRange.all')
                            : t('basicSettings.scanRange.custom', {
                                  count: String(
                                      scanSettings.includedDirs.length,
                                  ),
                              }),
                    onPress: () => {
                        showDialog('RadioDialog', {
                            title: t('basicSettings.scanRange'),
                            content: [
                                {
                                    label: t('basicSettings.scanRange.all'),
                                    value: 'all',
                                },
                                {
                                    label: t(
                                        'basicSettings.scanRange.customPick',
                                    ),
                                    value: 'custom',
                                },
                            ],
                            onOk: async (val: string | number) => {
                                if (val === 'all') {
                                    localMusic.setScanSettings({ mode: 'all' });
                                    refreshScanSettings();
                                    return;
                                }
                                pickupDirs(
                                    t('basicSettings.scanRange.customPick'),
                                    dirs => {
                                        localMusic.setScanSettings({
                                            mode: 'custom',
                                            includedDirs: dirs,
                                        });
                                        refreshScanSettings();
                                    },
                                );
                            },
                        });
                    },
                },
                {
                    title: t('basicSettings.excludedDirs'),
                    right: scanSettings.excludedDirs.length
                        ? t('basicSettings.excludedDirs.count', {
                              count: String(scanSettings.excludedDirs.length),
                          })
                        : t('basicSettings.excludedDirs.none'),
                    onPress: () => {
                        showDialog('RadioDialog', {
                            title: t('basicSettings.excludedDirs'),
                            content: [
                                {
                                    label: t('basicSettings.excludedDirs.add'),
                                    value: 'add',
                                },
                                {
                                    label: t(
                                        'basicSettings.excludedDirs.clear',
                                    ),
                                    value: 'clear',
                                },
                            ],
                            onOk: (val: string | number) => {
                                if (val === 'clear') {
                                    localMusic.setScanSettings({
                                        excludedDirs: [],
                                    });
                                    refreshScanSettings();
                                    return;
                                }
                                pickupDirs(
                                    t('basicSettings.excludedDirs.add'),
                                    dirs => {
                                        localMusic.setScanSettings({
                                            excludedDirs: dirs,
                                        });
                                        refreshScanSettings();
                                    },
                                );
                            },
                        });
                    },
                },
                createSwitch(
                    t('basicSettings.includeDownloadDir'),
                    'basic.includeDownloadDir',
                    scanSettings.includeDownloadDir,
                    newValue => {
                        localMusic.setScanSettings({
                            includeDownloadDir: newValue,
                        });
                        refreshScanSettings();
                    },
                ),
                {
                    title: t('basicSettings.minDuration'),
                    right: scanSettings.minDurationSec
                        ? t('basicSettings.minDuration.value', {
                              sec: String(scanSettings.minDurationSec),
                          })
                        : t('basicSettings.minDuration.none'),
                    onPress: () => {
                        showDialog('RadioDialog', {
                            title: t('basicSettings.minDuration'),
                            content: [
                                {
                                    label: t('basicSettings.minDuration.none'),
                                    value: 0,
                                },
                                {
                                    label: t(
                                        'basicSettings.minDuration.value',
                                        { sec: '5' },
                                    ),
                                    value: 5,
                                },
                                {
                                    label: t(
                                        'basicSettings.minDuration.value',
                                        { sec: '10' },
                                    ),
                                    value: 10,
                                },
                                {
                                    label: t(
                                        'basicSettings.minDuration.value',
                                        { sec: '20' },
                                    ),
                                    value: 20,
                                },
                            ],
                            onOk: (val: string | number) => {
                                localMusic.setScanSettings({
                                    minDurationSec: Number(val),
                                });
                                refreshScanSettings();
                            },
                        });
                    },
                },
                {
                    title: t('basicSettings.legacyPurge'),
                    onPress: async () => {
                        // 先预演：迁移没跑完 / 新引擎为空 都直接拦下，不弹「确认」骗用户点
                        const preview = await previewLegacyPurge();
                        if (!preview.ok) {
                            Toast.warn(
                                preview.reason === 'notMigrated'
                                    ? t('basicSettings.legacyPurgeNotMigrated')
                                    : t('basicSettings.legacyPurgeEmptyCore'),
                            );
                            return;
                        }
                        showDialog('SimpleDialog', {
                            title: t('basicSettings.legacyPurge'),
                            content:
                                t('basicSettings.legacyPurgeContent', {
                                    core: String(preview.coreCount),
                                    legacy: String(preview.legacyCount),
                                }) +
                                (preview.downloadExcluded
                                    ? `\n\n${t(
                                          'basicSettings.legacyPurgeDownloadWarn',
                                      )}`
                                    : ''),
                            onOk: async () => {
                                const res = await purgeLegacyStorage();
                                if (res.ok) {
                                    Toast.success(
                                        t('basicSettings.legacyPurgeDone'),
                                    );
                                }
                            },
                        });
                    },
                },
                {
                    title: t('basicSettings.autoScan'),
                    onPress: () => {
                        navigate(ROUTE_PATH.LOCAL);
                    },
                },
            ],
        },
        {
            title: t('basicSettings.plugin'),
            data: [
                createSwitch(
                    t('basicSettings.autoUpdatePlugin'),
                    'basic.autoUpdatePlugin',
                    autoUpdatePlugin ?? false,
                ),
                createSwitch(
                    t('basicSettings.albumFallbackEnabled'),
                    'basic.albumFallbackEnabled',
                    albumFallbackEnabled ?? true,
                ),
            ],
        },
        {
            title: t('basicSettings.playback'),
            data: [
                createSwitch(
                    t('basicSettings.notInterrupt'),
                    'basic.notInterrupt',
                    notInterrupt ?? false,
                ),
                createSwitch(
                    t('basicSettings.tryChangeSourceWhenPlayFail'),
                    'basic.tryChangeSourceWhenPlayFail',
                    tryChangeSourceWhenPlayFail ?? false,
                ),
                createRadio(
                    t('basicSettings.tempRemoteDuck'),
                    'basic.tempRemoteDuck',
                    ['pause', 'lowerVolume'],
                    tempRemoteDuck ?? 'pause',
                    {
                        pause: t('basicSettings.tempRemoteDuck.pause'),
                        lowerVolume: t(
                            'basicSettings.tempRemoteDuck.lowerVolume',
                        ),
                    },
                ),
                ...(tempRemoteDuck === 'lowerVolume'
                    ? [
                          createRadio(
                              t(
                                  'basicSettings.tempRemoteDuck.volumeDecreaseLevel',
                              ),
                              'basic.tempRemoteDuckVolume',
                              [0.3, 0.5, 0.8],
                              tempRemoteDuckVolume ?? 0.5,
                              {
                                  0.3: '30%',
                                  0.5: '50%',
                                  0.8: '80%',
                              },
                          ),
                      ]
                    : []),
                {
                    title: t('basicSettings.equalizer'),
                    right: undefined,
                    onPress: () => {
                        showPanel('Equalizer');
                    },
                },
                createRadio(
                    t('basicSettings.defaultPlayQuality'),
                    'basic.defaultPlayQuality',
                    qualityKeys,
                    defaultPlayQuality ?? 'standard',
                    {
                        low: t('musicQuality.low'),
                        standard: t('musicQuality.standard'),
                        high: t('musicQuality.high'),
                        super: t('musicQuality.super'),
                    },
                ),
            ],
        },
        ...(Platform.OS === 'android'
            ? [
                  {
                      title: t('basicSettings.car'),
                      footer: (
                          <ThemeText style={styles.footerText}>
                              {t('basicSettings.car.showLyricHint')}
                          </ThemeText>
                      ),
                      data: [
                          createSwitch(
                              t('basicSettings.car.showLyric'),
                              'sessionLyric.enabled',
                              sessionLyricEnabled ?? false,
                          ),
                      ],
                  },
              ]
            : []),
        ...(isAppWidgetSupported
            ? [
                  {
                      title: t('basicSettings.appWidget'),
                      footer: (
                          <ThemeText style={styles.footerText}>
                              {t('basicSettings.appWidget.hint')}
                          </ThemeText>
                      ),
                      data: [
                          {
                              title: t('basicSettings.appWidget.background'),
                              right: (
                                  <ThemeText style={styles.centerText}>
                                      {widgetStyle === 'cover'
                                          ? t('basicSettings.appWidget.cover')
                                          : t('basicSettings.appWidget.system')}
                                  </ThemeText>
                              ),
                              onPress() {
                                  showDialog('RadioDialog', {
                                      title: t(
                                          'basicSettings.appWidget.background',
                                      ),
                                      content: [
                                          {
                                              label: t(
                                                  'basicSettings.appWidget.system',
                                              ),
                                              value: 'system',
                                          },
                                          {
                                              label: t(
                                                  'basicSettings.appWidget.cover',
                                              ),
                                              value: 'cover',
                                          },
                                      ],
                                      onOk(value: string | number) {
                                          appWidget
                                              .setBackgroundStyle(
                                                  value as 'system' | 'cover',
                                              )
                                              .catch(() => {
                                                  Toast.warn(t('common.error'));
                                              });
                                      },
                                  });
                              },
                          },
                      ],
                  },
              ]
            : []),
        {
            title: t('basicSettings.lyric'),
            footer: <LyricSetting />,
            data: [],
        },
        {
            title: t('basicSettings.download'),
            data: [
                {
                    title: t('basicSettings.downloadPath'),
                    right: (
                        <ThemeText
                            fontSize="subTitle"
                            style={styles.centerText}
                            numberOfLines={3}
                        >
                            {downloadPath ?? pathConst.downloadMusicPath}
                        </ThemeText>
                    ),
                    onPress() {
                        navigate<'file-selector'>(ROUTE_PATH.FILE_SELECTOR, {
                            fileType: 'folder',
                            multi: false,
                            actionText: t(
                                'basicSettings.fileSelector.selectFolder',
                            ),
                            async onAction(selectedFiles) {
                                try {
                                    const targetDir = selectedFiles[0];
                                    if (!targetDir) {
                                        return false;
                                    }
                                    await readdir(targetDir.path);
                                    Config.setConfig(
                                        'basic.downloadPath',
                                        targetDir.path,
                                    );
                                    return true;
                                } catch {
                                    Toast.warn(
                                        t('toast.folderNotExistOrNoPermission'),
                                    );
                                    return false;
                                }
                            },
                        });
                    },
                },
                createRadio(
                    t('basicSettings.maxDownload'),
                    'basic.maxDownload',
                    [1, 3, 5, 7],
                    maxDownload ?? 3,
                ),
                createRadio(
                    t('basicSettings.defaultDownloadQuality'),
                    'basic.defaultDownloadQuality',
                    qualityKeys,
                    defaultDownloadQuality ?? 'standard',
                    {
                        low: t('musicQuality.low'),
                        standard: t('musicQuality.standard'),
                        high: t('musicQuality.high'),
                        super: t('musicQuality.super'),
                    },
                ),
            ],
        },
        {
            title: t('basicSettings.network'),
            data: [
                createSwitch(
                    t('basicSettings.useCelluarNetworkPlay'),
                    'basic.useCelluarNetworkPlay',
                    useCelluarNetworkPlay ?? false,
                ),
                createSwitch(
                    t('basicSettings.useCelluarNetworkDownload'),
                    'basic.useCelluarNetworkDownload',
                    useCelluarNetworkDownload ?? false,
                ),
            ],
        },
        {
            title: t('basicSettings.advanced'),
            // 默认折叠；展开后才显示小众项与桌面歌词微调
            data: advancedExpanded
                ? [
                      createSwitch(
                          t('basicSettings.musicDetailAwake'),
                          'basic.musicDetailAwake',
                          musicDetailAwake ?? false,
                      ),
                      createRadio(
                          t('basicSettings.associateLyricType'),
                          'basic.associateLyricType',
                          ['input', 'search'],
                          associateLyricType ?? 'search',
                          {
                              input: t(
                                  'basicSettings.associateLyricType.input',
                              ),
                              search: t(
                                  'basicSettings.associateLyricType.search',
                              ),
                          },
                      ),
                      createSwitch(
                          t('basicSettings.autoPlayWhenAppStart'),
                          'basic.autoPlayWhenAppStart',
                          autoPlayWhenAppStart ?? false,
                      ),
                      createSwitch(
                          t('basicSettings.autoStopWhenError'),
                          'basic.autoStopWhenError',
                          autoStopWhenError ?? false,
                      ),
                      createRadio(
                          t('basicSettings.playQualityOrder'),
                          'basic.playQualityOrder',
                          ['asc', 'desc'],
                          playQualityOrder ?? 'asc',
                          {
                              asc: t('basicSettings.playQualityOrder.asc'),
                              desc: t('basicSettings.playQualityOrder.desc'),
                          },
                      ),
                      createRadio(
                          t('basicSettings.downloadQualityOrder'),
                          'basic.downloadQualityOrder',
                          ['asc', 'desc'],
                          downloadQualityOrder ?? 'asc',
                          {
                              asc: t('basicSettings.downloadQualityOrder.asc'),
                              desc: t(
                                  'basicSettings.downloadQualityOrder.desc',
                              ),
                          },
                      ),
                  ]
                : [],
            footer: advancedExpanded ? (
                <>
                    <ListItem
                        withHorizontalPadding
                        heightType="small"
                        onPress={() => setAdvancedExpanded(false)}
                    >
                        <ListItem.Content
                            title={t('basicSettings.advanced.collapse')}
                        />
                        <ThemeText style={styles.centerText}>▴</ThemeText>
                    </ListItem>
                </>
            ) : (
                <ListItem
                    withHorizontalPadding
                    heightType="small"
                    onPress={() => setAdvancedExpanded(true)}
                >
                    <ListItem.Content
                        title={t('basicSettings.advanced.expand')}
                    />
                    <ThemeText style={styles.centerText}>▾</ThemeText>
                </ListItem>
            ),
        },
        {
            title: t('basicSettings.cache'),
            data: [
                {
                    title: t('basicSettings.cache.musicCacheLimit'),
                    right: (
                        <ThemeText style={styles.centerText}>
                            {maxCacheSize
                                ? sizeFormatter(maxCacheSize)
                                : '512M'}
                        </ThemeText>
                    ),
                    onPress() {
                        showPanel('SimpleInput', {
                            title: t('dialog.setCacheTitle'),
                            placeholder: t('dialog.setCachePlaceholder'),
                            onOk(text: string, closePanel: () => void) {
                                let val = parseInt(text, 10);
                                if (val < 100) {
                                    val = 100;
                                } else if (val > 8192) {
                                    val = 8192;
                                }
                                if (val >= 100 && val <= 8192) {
                                    Config.setConfig(
                                        'basic.maxCacheSize',
                                        val * 1024 * 1024,
                                    );
                                    closePanel();
                                    Toast.success(t('toast.cacheSetSuccess'));
                                }
                            },
                        });
                    },
                },

                {
                    title: t('basicSettings.cache.clearMusicCache'),
                    right: (
                        <ThemeText style={styles.centerText}>
                            {sizeFormatter(cacheSize.music)}
                        </ThemeText>
                    ),
                    onPress() {
                        showDialog('SimpleDialog', {
                            title: t('dialog.clearMusicCacheTitle'),
                            content: t('dialog.clearMusicCacheContent'),
                            async onOk() {
                                await clearCache('music');
                                Toast.success(t('toast.musicCacheCleared'));
                                refreshCacheSize();
                            },
                        });
                    },
                },
                {
                    title: t('basicSettings.cache.clearLyricCache'),
                    right: (
                        <ThemeText style={styles.centerText}>
                            {sizeFormatter(cacheSize.lyric)}
                        </ThemeText>
                    ),
                    onPress() {
                        showDialog('SimpleDialog', {
                            title: t('dialog.clearLyricCacheTitle'),
                            content: t('dialog.clearLyricCacheContent'),
                            async onOk() {
                                await clearCache('lyric');
                                Toast.success(t('toast.lyricCacheCleared'));
                                refreshCacheSize();
                            },
                        });
                    },
                },
                {
                    title: t('basicSettings.cache.clearImageCache'),
                    right: (
                        <ThemeText style={styles.centerText}>
                            {sizeFormatter(cacheSize.image)}
                        </ThemeText>
                    ),
                    onPress() {
                        showDialog('SimpleDialog', {
                            title: t('dialog.clearImageCacheTitle'),
                            content: t('dialog.clearImageCacheContent'),
                            async onOk() {
                                await clearCache('image');
                                Toast.success(t('toast.imageCacheCleared'));
                                refreshCacheSize();
                            },
                        });
                    },
                },
            ],
        },
    ];

    return (
        <View style={styles.wrapper}>
            <FlatList
                style={styles.headerContainer}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.headerContentContainer}
                horizontal
                data={basicOptions.map(it => it.title)}
                renderItem={({ item, index }) => (
                    <TouchableOpacity
                        onPress={() => {
                            // 点「高级设置」标签时若处于折叠态，先展开再定位，
                            // 避免折叠态下该 section 无 item 导致滚动定位失效
                            if (
                                item === t('basicSettings.advanced') &&
                                !advancedExpanded
                            ) {
                                setAdvancedExpanded(true);
                            }
                            sectionListRef.current?.scrollToLocation({
                                sectionIndex: index,
                                itemIndex: 0,
                            });
                        }}
                        activeOpacity={0.7}
                        style={styles.headerItemStyle}
                    >
                        <ThemeText fontWeight="bold">{item}</ThemeText>
                    </TouchableOpacity>
                )}
            />
            <SectionList
                sections={basicOptions}
                renderSectionHeader={({ section }) => (
                    <View style={styles.sectionHeader}>
                        <ThemeText
                            fontSize="subTitle"
                            fontColor="textSecondary"
                            fontWeight="bold"
                        >
                            {section.title}
                        </ThemeText>
                    </View>
                )}
                ref={sectionListRef}
                renderSectionFooter={({ section }) => {
                    return section.footer ?? null;
                }}
                renderItem={({ item }) => {
                    const Right = item.right;
                    const highlighted = item.title === highlightTitle;

                    return (
                        <View
                            style={
                                highlighted ? styles.anchorHighlight : undefined
                            }
                        >
                            <ListItem
                                withHorizontalPadding
                                heightType="small"
                                onPress={item.onPress}
                            >
                                <ListItem.Content title={item.title} />
                                {Right}
                            </ListItem>
                        </View>
                    );
                }}
            />
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        /** anchor 定位后的短暂高亮块（闸门跳转过来时用） */
        anchorHighlight: {
            borderRadius: rpx(16),
            backgroundColor: 'rgba(255,150,60,0.16)',
        },
        wrapper: {
            width: '100%',
            paddingBottom: rpx(24),
            flex: 1,
        },
        centerText: {
            textAlignVertical: 'center',
            maxWidth: rpx(400),
        },
        footerText: {
            fontSize: rpx(22),
            paddingHorizontal: rpx(32),
            paddingBottom: rpx(8),
            opacity: 0.7,
        },
        sectionHeader: {
            paddingHorizontal: rpx(32),
            height: rpx(80),
            flexDirection: 'row',
            alignItems: 'center',
            marginTop: rpx(24),
        },
        headerContainer: {
            height: rpx(80),
        },
        headerContentContainer: {
            height: rpx(80),
            alignItems: 'center',
            paddingHorizontal: rpx(24),
        },
        headerItemStyle: {
            paddingHorizontal: rpx(36),
            height: rpx(80),
            justifyContent: 'center',
            alignItems: 'center',
        },
    }),
);

function LyricSetting() {
    // 桌面歌词只剩上游那一套：开关/锁定都读写 floatingLyric.*
    const showStatusBarLyric = useAppConfig('floatingLyric.enabled');
    const enableAutoSearchLyric = useAppConfig('lyric.autoSearchLyric');
    const desktopLocked = useAppConfig('floatingLyric.desktop.locked');

    const { t } = useI18N();

    const autoSearchLyric = createSwitch(
        t('basicSettings.lyric.autoSearchLyric'),
        'lyric.autoSearchLyric',
        enableAutoSearchLyric ?? false,
    );

    const lockDesktopLyric = createSwitch(
        t('basicSettings.lyric.desktopLocked'),
        'floatingLyric.desktop.locked',
        Boolean(desktopLocked),
    );

    const openStatusBarLyric = createSwitch(
        t('basicSettings.lyric.showStatusBarLyric'),
        'floatingLyric.enabled',
        Boolean(showStatusBarLyric),
        async newValue => {
            try {
                if (newValue) {
                    // 开启即解锁：锁定态浮层不可操作，开关本身就是用户意图
                    Config.setConfig('floatingLyric.desktop.locked', false);
                    // 上游 enable 自带权限检查（无权限时发事件引导授权）
                    await floatingLyric.enable();
                    Toast.warn(t('basicSettings.lyric.foregroundHint'));
                } else {
                    floatingLyric.disable();
                }
            } catch {}
        },
    );

    return (
        <View>
            <ListItem
                withHorizontalPadding
                heightType="small"
                onPress={autoSearchLyric.onPress}
            >
                <ListItem.Content title={autoSearchLyric.title} />
                {autoSearchLyric.right}
            </ListItem>
            <ListItem
                withHorizontalPadding
                heightType="small"
                onPress={openStatusBarLyric.onPress}
            >
                <ListItem.Content title={openStatusBarLyric.title} />
                {openStatusBarLyric.right}
            </ListItem>
            <ListItem
                withHorizontalPadding
                heightType="small"
                onPress={lockDesktopLyric.onPress}
            >
                <ListItem.Content title={lockDesktopLyric.title} />
                {lockDesktopLyric.right}
            </ListItem>
            <ListItem
                withHorizontalPadding
                heightType="small"
                onPress={() => showPanel('DesktopLyricStyle')}
            >
                <ListItem.Content
                    title={t('basicSettings.lyric.desktopStyle')}
                />
            </ListItem>
        </View>
    );
}
