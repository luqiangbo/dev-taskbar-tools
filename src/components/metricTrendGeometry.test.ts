import { describe, expect, it } from "vitest";
import type { DashboardSample } from "./dashboardTelemetry";
import {
  buildSeriesSegments,
  buildSmoothAreaPath,
  buildSmoothLinePath,
  computeYAxisMax,
  findNearestSampleIndex,
} from "./metricTrendGeometry";

function sample(timestamp: number, cpu: number | null, download = 0): DashboardSample {
  return { timestamp, upload: 0, download, cpu, memory: 0 };
}

describe("metricTrendGeometry", () => {
  it("百分比模式固定上限 100，网速模式在全零时提供安全默认上限并向上取整到整刻度", () => {
    expect(computeYAxisMax(42, true)).toBe(100);
    expect(computeYAxisMax(0, false)).toBe(1024);
    const max = computeYAxisMax(850, false, 4);
    expect(max).toBeGreaterThanOrEqual(850 * 1.12);
    expect(max % 4).toBe(0);
  });

  it("空值样本会断开为独立线段而不伪造零值", () => {
    const samples: DashboardSample[] = [
      sample(1000, 20),
      sample(2000, 40),
      sample(3000, null),
      sample(4000, 60),
    ];
    const segments = buildSeriesSegments(samples, "cpu", 1000, 4000, 100, 50, 10, 300, 100);
    expect(segments).toHaveLength(2);
    expect(segments[0]).toHaveLength(2);
    expect(segments[1]).toHaveLength(1);
    expect(segments[0][0].y).toBeCloseTo(90, 3);
    expect(segments[1][0].y).toBeCloseTo(50, 3);
  });

  it("生成平滑折线与闭合面积路径，单点仅输出起点而不生成无效面积", () => {
    const single = [{ x: 100, y: 50, value: 50, timestamp: 1000 }];
    expect(buildSmoothLinePath(single)).toBe("M100.0,50.0");
    expect(buildSmoothAreaPath(single, 110)).toBe("");

    const pts = [
      { x: 50, y: 90, value: 20, timestamp: 1000 },
      { x: 150, y: 30, value: 80, timestamp: 2000 },
      { x: 250, y: 60, value: 50, timestamp: 3000 },
    ];
    const line = buildSmoothLinePath(pts);
    expect(line.startsWith("M50.0,90.0C")).toBe(true);
    const area = buildSmoothAreaPath(pts, 110);
    expect(area.endsWith("L250.0,110.0L50.0,110.0Z")).toBe(true);
  });

  it("按时间戳二分查找最近的悬停样本", () => {
    const samples = [sample(1000, 10), sample(2000, 20), sample(5000, 50)];
    expect(findNearestSampleIndex([], 1500)).toBe(-1);
    expect(findNearestSampleIndex(samples, 900)).toBe(0);
    expect(findNearestSampleIndex(samples, 1400)).toBe(0);
    expect(findNearestSampleIndex(samples, 1600)).toBe(1);
    expect(findNearestSampleIndex(samples, 4200)).toBe(2);
  });
});
