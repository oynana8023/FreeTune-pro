import { resolveCoverFlowMetrics } from "./metrics";

describe("coverFlow metrics", () => {
    it("竖屏手机：走竖屏流、compact 档，封面吃屏宽 62%", () => {
        const m = resolveCoverFlowMetrics({ width: 393, height: 852 });
        expect(m.axis).toBe("vertical");
        expect(m.layout).toBe("compact");
        expect(m.coverSize).toBe(244);
        expect(m.angle).toBe(34);
    });

    it("竖屏步长 = 封面 + 倒影 + 间距（倒影是真实占位）", () => {
        const m = resolveCoverFlowMetrics({ width: 393, height: 852 });
        expect(m.reflectionHeight).toBeGreaterThan(0);
        expect(m.stride).toBe(m.coverSize + m.reflectionHeight + m.gap);
    });

    it("长竖屏 412×915 仍是 compact，封面不超过屏宽 62%", () => {
        const m = resolveCoverFlowMetrics({ width: 412, height: 915 });
        expect(m.axis).toBe("vertical");
        expect(m.layout).toBe("compact");
        expect(m.coverSize).toBeLessThanOrEqual(Math.round(412 * 0.62));
    });

    it("手机横屏 915×412：宽度已经落进 expanded，但矮窗必须降级 medium", () => {
        const m = resolveCoverFlowMetrics({ width: 915, height: 412 });
        expect(m.axis).toBe("horizontal");
        expect(m.layout).toBe("medium");
        expect(m.coverSize).toBe(206);
        expect(m.angle).toBe(36);
    });

    it("矮横屏关掉倒影：412 高不够，倒影只会顶住歌名", () => {
        const m = resolveCoverFlowMetrics({ width: 915, height: 412 });
        expect(m.reflectionHeight).toBe(0);
    });

    it("横屏步长 = 封面 + 间距（倒影不参与水平位移）", () => {
        const m = resolveCoverFlowMetrics({ width: 1280, height: 800 });
        expect(m.stride).toBe(m.coverSize + m.gap);
        expect(m.reflectionHeight).toBeGreaterThan(0);
    });

    it("平板横屏 1280×800 走 expanded，角 40°", () => {
        const m = resolveCoverFlowMetrics({ width: 1280, height: 800 });
        expect(m.axis).toBe("horizontal");
        expect(m.layout).toBe("expanded");
        expect(m.angle).toBe(40);
    });

    it("车机 2340×1080 判为超宽：封面封顶 300、角 44°", () => {
        const m = resolveCoverFlowMetrics({ width: 2340, height: 1080 });
        expect(m.axis).toBe("horizontal");
        expect(m.coverSize).toBeLessThanOrEqual(300);
        expect(m.angle).toBe(44);
        expect(m.edgeFadeWidth).toBeGreaterThan(72);
    });

    it("reflection=false 时倒影高度归零，竖屏步长同步缩短", () => {
        const on = resolveCoverFlowMetrics({ width: 393, height: 852 });
        const off = resolveCoverFlowMetrics({
            width: 393,
            height: 852,
            reflection: false,
        });
        expect(off.reflectionHeight).toBe(0);
        expect(off.stride).toBe(on.stride - on.reflectionHeight);
    });

    it("极窄窗口：封面不越下限（180dp），也不会小于零", () => {
        const m = resolveCoverFlowMetrics({ width: 200, height: 300 });
        expect(m.coverSize).toBeGreaterThanOrEqual(180);
        expect(m.gap).toBeGreaterThan(0);
        expect(m.stride).toBeGreaterThan(m.coverSize);
    });

    it("显式 axis 可覆盖（单测/预览用），且档位判定不受轴影响", () => {
        const m = resolveCoverFlowMetrics({
            width: 900,
            height: 1200,
            axis: "horizontal",
        });
        expect(m.axis).toBe("horizontal");
        expect(m.layout).toBe("expanded");
    });

    it("平板竖持 800×1280 走竖屏流、medium 档，封面受上限约束", () => {
        const m = resolveCoverFlowMetrics({ width: 800, height: 1280 });
        expect(m.axis).toBe("vertical");
        expect(m.layout).toBe("medium");
        expect(m.coverSize).toBeLessThanOrEqual(400);
    });
});
