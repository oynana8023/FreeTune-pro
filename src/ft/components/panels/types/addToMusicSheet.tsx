import ListItem from '@ft/base/listItem';
import PanelBase from '@ft/components/panels/base/panelBase';
import PanelHeader from '@ft/components/panels/base/panelHeader';
import { useI18N } from '@ft/i18n';
import { ImgAsset } from '@ft/tokens/assetsConst';
import rpx, { vmax, responsiveStyles } from '@ft/utils/rpx';
import Toast from '@ft/utils/toast';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { FlatList } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import MusicSheet, { useSheetsBase } from '@/compat/musicSheet';

import { hidePanel, showPanel } from '../usePanel';

interface IAddToMusicSheetProps {
    musicItem: IMusic.IMusicItem | IMusic.IMusicItem[];
    // 如果是新建歌单，可以传入一个默认的名称
    newSheetDefaultName?: string;
}

export default function AddToMusicSheet(props: IAddToMusicSheetProps) {
    const sheets = useSheetsBase();

    const { musicItem = [], newSheetDefaultName } = props ?? {};
    const safeAreaInsets = useSafeAreaInsets();
    const { t } = useI18N();

    return (
        <PanelBase
            renderBody={() => (
                <>
                    <PanelHeader
                        hideButtons
                        title={t('panel.addToMusicSheet.title', {
                            count: Array.isArray(musicItem)
                                ? musicItem.length
                                : 1,
                        })}
                    />
                    <View style={style.wrapper}>
                        <FlatList
                            data={sheets ?? []}
                            keyExtractor={sheet => sheet.id}
                            style={{
                                marginBottom: safeAreaInsets.bottom,
                            }}
                            ListHeaderComponent={
                                <ListItem
                                    withHorizontalPadding
                                    key="new"
                                    onPress={() => {
                                        showPanel('CreateMusicSheet', {
                                            defaultName: newSheetDefaultName,
                                            async onSheetCreated(
                                                sheetId: string,
                                            ) {
                                                try {
                                                    await MusicSheet.addMusic(
                                                        sheetId,
                                                        musicItem,
                                                    );
                                                    Toast.success(
                                                        t(
                                                            'panel.addToMusicSheet.toast.success',
                                                        ),
                                                    );
                                                } catch {
                                                    Toast.warn(
                                                        t(
                                                            'panel.addToMusicSheet.toast.fail',
                                                        ),
                                                    );
                                                }
                                            },
                                            onCancel() {
                                                showPanel('AddToMusicSheet', {
                                                    musicItem: musicItem,
                                                    newSheetDefaultName,
                                                });
                                            },
                                        });
                                    }}
                                >
                                    <ListItem.ListItemImage
                                        fallbackImg={ImgAsset.add}
                                    />
                                    <ListItem.Content
                                        title={t(
                                            'panel.addToMusicSheet.newMusicSheet',
                                        )}
                                    />
                                </ListItem>
                            }
                            renderItem={({ item: sheet }) => (
                                <ListItem
                                    withHorizontalPadding
                                    key={`${sheet.id}`}
                                    onPress={async () => {
                                        try {
                                            await MusicSheet.addMusic(
                                                sheet.id,
                                                musicItem,
                                            );
                                            hidePanel();
                                            Toast.success(
                                                t(
                                                    'panel.addToMusicSheet.toast.success',
                                                ),
                                            );
                                        } catch {
                                            Toast.warn(
                                                t(
                                                    'panel.addToMusicSheet.toast.fail',
                                                ),
                                            );
                                        }
                                    }}
                                >
                                    <ListItem.ListItemImage
                                        uri={sheet.coverImg}
                                        fallbackImg={ImgAsset.albumDefault}
                                    />
                                    <ListItem.Content
                                        title={sheet.title}
                                        description={t(
                                            'panel.addToMusicSheet.count',
                                            {
                                                count: sheet.worksNum ?? '-',
                                            },
                                        )}
                                    />
                                </ListItem>
                            )}
                        />
                    </View>
                </>
            )}
            height={vmax(70)}
        />
    );
}

const style = responsiveStyles(() =>
    StyleSheet.create({
        wrapper: {
            width: '100%',
            flex: 1,
        },
        header: {
            paddingHorizontal: rpx(24),
            marginTop: rpx(36),
            marginBottom: rpx(36),
        },
    }),
);
