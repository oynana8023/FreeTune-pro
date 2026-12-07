/** `color` 库的最小类型声明（覆盖本项目实际用到的链式 API），避免为类型多装一个包 */
declare module 'color' {
    interface ColorInstance {
        alpha(a: number): ColorInstance;
        alpha(): number;
        red(v?: number): number;
        green(v?: number): number;
        blue(v?: number): number;
        hue(v?: number): number;
        saturationl(v?: number): number;
        lightness(v?: number): number;
        saturate(r: number): ColorInstance;
        desaturate(r: number): ColorInstance;
        lighten(r: number): ColorInstance;
        darken(r: number): ColorInstance;
        grayscale(): ColorInstance;
        mix(c: ColorInstance | string, r?: number): ColorInstance;
        rgb(): ColorInstance;
        rgba(): ColorInstance;
        hsl(): ColorInstance;
        hsla(): ColorInstance;
        hsv(): ColorInstance;
        hex(): string;
        hexa(): string;
        rgbArray(): number[];
        hslArray(): number[];
        isDark(): boolean;
        isLight(): boolean;
        toString(): string;
    }
    interface ColorConstructor {
        (color: string | number, model?: string): ColorInstance;
        new (color: string | number, model?: string): ColorInstance;
        rgb(r: number, g: number, b: number): ColorInstance;
        hsl(h: number, s: number, l: number): ColorInstance;
        mix(c1: string, c2: string, ratio?: number): ColorInstance;
    }
    const Color: ColorConstructor;
    /** 同名类型别名：让 `color: Color` 这种旧写法继续可用（与值声明不冲突） */
    type Color = ColorInstance;
    export = Color;
}
