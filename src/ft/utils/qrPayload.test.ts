import { isImagePayload, normalizeImageUri } from "./qrPayload";

describe("qrPayload", () => {
    it("文本扫码链接不进图片分支", () => {
        expect(isImagePayload("https://qrcode.kugou.com/login?key=abc")).toBe(false);
        expect(normalizeImageUri("https://qrcode.kugou.com/login?key=abc")).toBe(
            "https://qrcode.kugou.com/login?key=abc",
        );
    });

    it("data URL 与图片后缀判定为图片", () => {
        expect(isImagePayload("data:image/png;base64,AAAA")).toBe(true);
        expect(isImagePayload("https://img.example.com/q.png?x=1")).toBe(true);
        expect(isImagePayload("https://img.example.com/q.JPEG")).toBe(true);
    });

    it("裸 base64 补 data URL 前缀", () => {
        const raw = "iVBORw0KGgo".repeat(80);
        expect(isImagePayload(raw)).toBe(true);
        expect(normalizeImageUri(raw)).toBe(`data:image/png;base64,${raw}`);
    });

    it("长的 JSON 不会被误判成图片", () => {
        const json = `{"k":"${"x".repeat(600)}"}`;
        expect(isImagePayload(json)).toBe(false);
    });
});
