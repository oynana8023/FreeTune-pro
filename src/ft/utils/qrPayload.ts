/**
 * 登录二维码载荷判定（纯函数，便于单测）
 *
 * 协议里登录票据可能是「扫码链接」，也可能是「画好的二维码图片」。
 * App 必须能分辨：图片走 <Image>，文本才交给 QR 编码器。
 */

/** 判断一个载荷是不是图片地址：data URL、常见图片后缀、或超长裸 base64 */
export function isImagePayload(payload: string): boolean {
    const text = String(payload ?? "").trim();
    if (!text) return false;
    if (/^data:image\//i.test(text)) return true;
    if (/\.(png|jpg|jpeg|gif|webp|bmp)(\?|#|$)/i.test(text)) return true;
    // 没有前缀的超长 base64（插件很常见）——二维码文本不会这么长
    return text.length > 512 && !/^\s*(https?:|\{)/i.test(text);
}

/** 裸 base64 补成 data URL，其余原样 */
export function normalizeImageUri(payload: string): string {
    const text = String(payload ?? "").trim();
    if (/^data:image\//i.test(text) || /^https?:/i.test(text)) {
        return text;
    }
    if (isImagePayload(text)) {
        return `data:image/png;base64,${text}`;
    }
    return text;
}
