import FastImage from '@ft/base/fastImage';
import Icon from '@ft/base/icon';
import ThemeText from '@ft/base/themeText';
import { useConceptPalette } from '@ft/tokens/conceptTokens';
import { fontSizeConst } from '@ft/tokens/uiConst';
import rpx, { responsiveStyles } from '@ft/utils/rpx';
import dayjs from 'dayjs';
import React from 'react';
import { StyleSheet, View } from 'react-native';

import type { Comment } from '@/types';

interface ICommentProps {
    comment: Comment;
}

export default function Comment(props: ICommentProps) {
    const { comment } = props;

    const hasFooter = comment.like || comment.createdAt || comment.location;
    const palette = useConceptPalette();

    return (
        <View style={styles.container}>
            <View style={styles.headerLine}>
                <FastImage source={comment.avatar} style={styles.avatar} />
                <ThemeText numberOfLines={1} fontSize={'subTitle'}>
                    {comment.nickName}
                </ThemeText>
            </View>
            <View style={styles.content}>
                <ThemeText fontSize="description" style={styles.commentText}>
                    {comment.comment}
                </ThemeText>
            </View>
            {hasFooter ? (
                <View style={styles.footer}>
                    <ThemeText
                        fontSize="description"
                        fontColor="textSecondary"
                        numberOfLines={1}
                    >
                        {comment.createdAt
                            ? dayjs(comment.createdAt).format('YYYY-MM-DD') +
                              ' '
                            : ''}
                        {comment.location}
                    </ThemeText>
                    {comment.like ? (
                        <View style={styles.like}>
                            <Icon
                                name="hand-thumb-up"
                                size={fontSizeConst.content}
                                color={palette.textSecondary}
                            />
                            <ThemeText
                                fontSize="description"
                                fontColor="textSecondary"
                                numberOfLines={1}
                            >
                                {comment.like}
                            </ThemeText>
                        </View>
                    ) : null}
                </View>
            ) : null}
        </View>
    );
}

const styles = responsiveStyles(() =>
    StyleSheet.create({
        container: {
            padding: rpx(24),
            width: '100%',
            gap: rpx(16),
        },
        avatar: {
            width: rpx(48),
            height: rpx(48),
            borderRadius: rpx(24),
        },
        headerLine: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: rpx(16),
        },
        content: {
            paddingLeft: rpx(64),
        },
        commentText: {
            lineHeight: 1.6 * fontSizeConst.description,
        },
        footer: {
            paddingLeft: rpx(64),
            flexDirection: 'row',
            justifyContent: 'space-between',
        },
        like: {
            flexDirection: 'row',
            columnGap: rpx(6),
            alignItems: 'center',
        },
    }),
);
