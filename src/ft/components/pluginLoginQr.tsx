/**
 * 插件登录二维码：文本 QR 与图片 QR 两种形态
 *
 * 协议里 `loginQrCreate` 返回的可能是「扫码链接」（content），也可能是「已经画好的二维码图片」
 * （qrImage，URL 或 data URL）。以前两者都被塞进自绘 QRCode 组件当**文本**编码，
 * 图片形态时屏幕上出现的是「这张图片地址的二维码」，扫了当然登不上——QQ 这类
 * 必须图片二维码的平台因此永远走不通。这里按形态分流：图片走 <Image>，文本才生成二维码。
 */
import { isImagePayload, normalizeImageUri } from "@ft/utils/qrPayload";
import rpx from "@ft/utils/rpx";
import React from "react";
import { Image, StyleSheet, View } from "react-native";


import QRCode from "@/ft/pages/kugouLite/components/QRCode";

export { isImagePayload, normalizeImageUri };

export interface IPluginLoginQrProps {
    /** 扫码链接（文本） */
    content?: string;
    /** 二维码图片（http(s) URL 或 data URL / 裸 base64） */
    image?: string;
    size?: number;
    color?: string;
}

export default function PluginLoginQr({
    content,
    image,
    size = rpx(360),
    color,
}: IPluginLoginQrProps) {
    // 图片优先：插件给了 qrImage 就一定用它，不要退回文本编码
    const imageUri = image
        ? normalizeImageUri(image)
        : content && isImagePayload(content)
          ? normalizeImageUri(content)
          : "";
    if (imageUri) {
        return (
            <View style={style.box}>
                <Image
                    source={{ uri: imageUri }}
                    style={[style.image, { width: size, height: size }]}
                    resizeMode="contain"
                />
            </View>
        );
    }
    if (!content) {
        return null;
    }
    return (
        <View style={style.box}>
            <QRCode
                content={content}
                size={size}
                color={color}
                background="#FFFFFF"
            />
        </View>
    );
}

const style = StyleSheet.create({
    box: {
        alignItems: "center",
        justifyContent: "center",
    },
    image: {
        borderRadius: 12,
    },
});
