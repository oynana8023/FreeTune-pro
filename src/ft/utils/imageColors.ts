/**
 * 封面取色（JS 侧门面）
 *
 * 真实取色走原生 `FTImageColor`（BitmapFactory 解码 + 上游小部件同款「饱和度加权平均」，
 * 结果比哈希色准确得多）。原生不可用（iOS / 未注册 / 解码失败）时回退到
 * 「按 uri 派生稳定配色」的降级实现，保证「自定义主题」永远拿得到三种颜色。
 *
 * 调用方只关心 `IImageColorsAndroid`，不需要判断走了哪条路。
 */
import { NativeModules } from 'react-native';

export interface IImageColorsAndroid {
    platform: 'android';
    dominant: string;
    average: string;
    vibrant: string;
    fallback: string;
}

interface INativeImageColor {
    getColors: (
        uri: string,
    ) => Promise<{
        dominant?: string | null;
        average?: string | null;
        vibrant?: string | null;
    }>;
}

const NativeImageColor = NativeModules.FTImageColor as
    | INativeImageColor
    | undefined;

function hashString(input: string): number {
    let hash = 0;
    for (let i = 0; i < input.length; i++) {
        // 这里就是要 32 位整数截断（与 Java/Kotlin 侧 hash 保持一致）
        // eslint-disable-next-line no-bitwise
        hash = (hash * 31 + input.charCodeAt(i)) | 0;
    }
    return Math.abs(hash);
}

function hslToHex(h: number, s: number, l: number): string {
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const hp = h / 60;
    const x = c * (1 - Math.abs((hp % 2) - 1));
    let r = 0;
    let g = 0;
    let b = 0;
    if (hp < 1) [r, g, b] = [c, x, 0];
    else if (hp < 2) [r, g, b] = [x, c, 0];
    else if (hp < 3) [r, g, b] = [0, c, x];
    else if (hp < 4) [r, g, b] = [0, x, c];
    else if (hp < 5) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const m = l - c / 2;
    const toHex = (v: number) =>
        Math.round((v + m) * 255)
            .toString(16)
            .padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

/** 降级：按 uri 派生一组稳定、和谐的暖调色（原生不可用时用） */
function hashColors(uri: string, fallback: string): IImageColorsAndroid {
    const seed = hashString(uri);
    const hue = seed % 360;
    return {
        platform: 'android',
        dominant: hslToHex(hue, 0.42, 0.52) || fallback,
        average: hslToHex((hue + 18) % 360, 0.3, 0.44) || fallback,
        vibrant: hslToHex((hue + 340) % 360, 0.52, 0.58) || fallback,
        fallback,
    };
}

const ImageColors = {
    async getColors(
        uri: string,
        options?: { fallback?: string },
    ): Promise<IImageColorsAndroid> {
        const fallback = options?.fallback ?? '#F0A26E';

        if (NativeImageColor?.getColors) {
            try {
                const native = await NativeImageColor.getColors(uri);
                // 三色全空 = 解码失败（404 / 本地文件已删 / 全透明），此时用哈希色，
                // 不要拿 fallback 顶替三个字段——那会让整页变成同一种颜色
                if (native?.dominant || native?.average || native?.vibrant) {
                    const derived = hashColors(uri, fallback);
                    return {
                        platform: 'android',
                        dominant: native.dominant ?? derived.dominant,
                        average: native.average ?? derived.average,
                        vibrant: native.vibrant ?? derived.vibrant,
                        fallback,
                    };
                }
            } catch {
                // 原生异常不向上抛，静默走降级
            }
        }

        return hashColors(uri, fallback);
    },
};

export default ImageColors;
