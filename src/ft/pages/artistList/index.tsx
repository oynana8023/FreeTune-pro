import AppBar from '@ft/base/appBar';
import ConceptBackground from '@ft/base/conceptBackground';
import StatusBar from '@ft/base/statusBar';
import VerticalSafeAreaView from '@ft/base/verticalSafeAreaView';
import MusicBar from '@ft/components/musicBar';
import { useI18N } from '@ft/i18n';
import globalStyle from '@ft/tokens/globalStyle';
import React from 'react';

import Body from './components/body';

export default function ArtistList() {
    const { t } = useI18N();

    return (
        <VerticalSafeAreaView style={globalStyle.fwflex1}>
            <ConceptBackground />
            <StatusBar />
            <AppBar>{t('home.artistWallTitle')}</AppBar>
            <Body />
            <MusicBar />
        </VerticalSafeAreaView>
    );
}
