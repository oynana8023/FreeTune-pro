/**
 * 登录态关联插件（可选）
 *
 * 为什么要有这块：同一台机上可能装着同一个音源的两份插件（不同名字、不同版本），
 * 账号只能从**其中一个**登录。想让另一份也能取到音源，就必须让用户明确勾一下——
 * 而不是 App 自作主张按厂商名把 token 撒给所有插件（那会把 A 平台的登录态写进 B 平台）。
 */

import ThemeSwitch from '@ft/base/switch';
import ThemeText from '@ft/base/themeText';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import rpx from '@ft/utils/rpx';
import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
    linkCandidates,
    getLinkedPlatforms,
    setLinkedPlatforms,
} from '@/ft/core/accountLink';

export interface AccountLinkPanelProps {
    /** 当前登录的这个插件 platform */
    platform: string;
    /** 存好之后通知外面重推一次登录态 */
    onChanged?: (linked: string[]) => void;
}

export default function AccountLinkPanel({
    platform,
    onChanged,
}: AccountLinkPanelProps) {
    const palette = useConceptPalette();
    const [linked, setLinked] = useState<string[]>([]);
    const [version, setVersion] = useState(0);

    const reload = useCallback(() => {
        setLinked(getLinkedPlatforms(platform) ?? []);
        setVersion(value => value + 1);
    }, [platform]);

    useEffect(reload, [reload]);

    const candidates = linkCandidates(platform);
    if (!candidates.length) {
        return null;
    }

    const toggle = (target: string, next: boolean) => {
        const list = next
            ? Array.from(new Set([...linked, target]))
            : linked.filter(item => item !== target);
        setLinkedPlatforms(platform, list);
        setLinked(list);
        onChanged?.(list);
        setVersion(value => value + 1);
    };

    void version;

    return (
        <View style={style.wrap}>
            <ThemeText fontSize="description" fontWeight="bold">
                登录态也写给这些插件
            </ThemeText>
            <ThemeText
                fontSize="description"
                style={[style.hint, { color: palette.textSecondary }]}
            >
                {`默认只写给你现在登录的这个插件。同一音源装了多份（名字/版本不同）时，想让它一起能听就勾上。跨平台的登录态不会互传。`}
            </ThemeText>
            {candidates.map(item => (
                <View
                    key={item.platform}
                    style={[style.row, { borderColor: palette.divider }]}
                >
                    <View style={style.rowText}>
                        <ThemeText fontSize="description">
                            {item.name}
                        </ThemeText>
                        <ThemeText
                            fontSize="description"
                            style={{ color: palette.textSecondary }}
                        >
                            {`${item.platform}${
                                item.enabled ? '' : '（已停用）'
                            }${
                                item.supportsLogin
                                    ? ' · 可自己扫码登录'
                                    : ' · 只接收登录态'
                            }`}
                        </ThemeText>
                    </View>
                    <ThemeSwitch
                        value={linked.includes(item.platform)}
                        onValueChange={(next: boolean) =>
                            toggle(item.platform, next)
                        }
                    />
                </View>
            ))}
        </View>
    );
}

const style = StyleSheet.create({
    wrap: {
        marginTop: rpx(24),
        gap: rpx(12),
    },
    hint: {
        lineHeight: rpx(34),
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderTopWidth: rpx(1),
        paddingVertical: rpx(16),
        gap: rpx(16),
    },
    rowText: {
        flex: 1,
        gap: rpx(4),
    },
});
