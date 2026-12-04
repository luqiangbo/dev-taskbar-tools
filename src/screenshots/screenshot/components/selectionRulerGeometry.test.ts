import { describe, expect, it } from "vitest";
import { computeRulerTicks } from "./selectionRulerGeometry";

describe("截图区域尺寸标尺刻度", () => {
  it("按 1x 和高 DPI 缩放正确计算主次刻度", () => {
    const standard = computeRulerTicks(200, 200);
    expect(standard.majorStep).toBe(50);
    expect(standard.minorStep).toBe(10);
    expect(standard.ticks.filter((t) => t.major).map((t) => t.value)).toEqual([
      0, 50, 100, 150, 200,
    ]);

    const hidpi = computeRulerTicks(200, 400);
    expect(hidpi.majorStep).toBe(100);
    expect(hidpi.ticks.filter((t) => t.major).map((t) => t.value)).toEqual([
      0, 100, 200, 300, 400,
    ]);
  });

  it("非正尺寸返回空刻度列表", () => {
    expect(computeRulerTicks(0, 100).ticks).toEqual([]);
    expect(computeRulerTicks(100, 0).ticks).toEqual([]);
  });
});
