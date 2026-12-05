import type { DashboardSample } from "./dashboardTelemetry";

export type SampleKey = "upload" | "download" | "cpu" | "memory";

export interface PlotPoint {
  x: number;
  y: number;
  value: number;
  timestamp: number;
}

export function formatChartTime(timestamp: number, showSeconds: boolean): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  if (!showSeconds) return `${hh}:${mm}`;
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

/**
 * Computes a clean, human-friendly upper bound for non-percent metrics (e.g. bytes/s)
 * divisible by `steps` (4) so every Y-axis gridline lands on an even value.
 */
export function computeYAxisMax(maxValue: number, percent: boolean, steps = 4): number {
  if (percent) return 100;
  if (!Number.isFinite(maxValue) || maxValue <= 0) return 1024;
  const rawStep = (maxValue * 1.12) / steps;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const niceUnit =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return niceUnit * magnitude * steps;
}

/**
 * Splits a series into contiguous non-null segments so missing intervals render as gaps
 * instead of fabricated zeros.
 */
export function buildSeriesSegments(
  samples: DashboardSample[],
  key: SampleKey,
  minTs: number,
  maxTs: number,
  yMax: number,
  plotLeft: number,
  plotTop: number,
  plotWidth: number,
  plotHeight: number,
): PlotPoint[][] {
  const segments: PlotPoint[][] = [];
  let current: PlotPoint[] = [];
  const tsSpan = Math.max(1, maxTs - minTs);
  const safeYMax = Math.max(1e-6, yMax);

  for (const sample of samples) {
    const raw = sample[key];
    if (raw === null || raw === undefined || !Number.isFinite(raw)) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
      continue;
    }
    const clamped = Math.max(0, Math.min(safeYMax, raw));
    const xRatio = samples.length === 1 ? 0.5 : (sample.timestamp - minTs) / tsSpan;
    const x = plotLeft + Math.max(0, Math.min(1, xRatio)) * plotWidth;
    const y = plotTop + (1 - clamped / safeYMax) * plotHeight;
    current.push({ x, y, value: raw, timestamp: sample.timestamp });
  }
  if (current.length > 0) segments.push(current);
  return segments;
}

/**
 * Generates a Fritsch–Carlson monotone cubic Bezier SVG path for a contiguous segment.
 * Never overshoots below baseline or above local extrema.
 */
export function buildSmoothLinePath(points: PlotPoint[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  if (points.length === 2) {
    return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}L${points[1].x.toFixed(1)},${points[1].y.toFixed(1)}`;
  }

  const n = points.length;
  const dx = Array.from<number>({ length: n - 1 });
  const slope = Array.from<number>({ length: n - 1 });
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-3, points[i + 1].x - points[i].x);
    slope[i] = (points[i + 1].y - points[i].y) / dx[i];
  }

  const tangent = Array.from<number>({ length: n });
  tangent[0] = slope[0];
  tangent[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) {
      tangent[i] = 0;
    } else {
      tangent[i] =
        (3 * (dx[i - 1] + dx[i])) /
        ((2 * dx[i] + dx[i - 1]) / slope[i - 1] + (dx[i] + 2 * dx[i - 1]) / slope[i]);
    }
  }

  let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const h = dx[i] / 3;
    const c1x = p0.x + h;
    const c1y = p0.y + tangent[i] * h;
    const c2x = p1.x - h;
    const c2y = p1.y - tangent[i + 1] * h;
    d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
  }
  return d;
}

export function buildSmoothAreaPath(points: PlotPoint[], baselineY: number): string {
  if (points.length < 2) return "";
  const line = buildSmoothLinePath(points);
  const first = points[0];
  const last = points[points.length - 1];
  return `${line}L${last.x.toFixed(1)},${baselineY.toFixed(1)}L${first.x.toFixed(1)},${baselineY.toFixed(1)}Z`;
}

/**
 * Finds the index of the sample whose timestamp is closest to `targetTimestamp`.
 */
export function findNearestSampleIndex(
  samples: DashboardSample[],
  targetTimestamp: number,
): number {
  if (samples.length === 0) return -1;
  if (samples.length === 1) return 0;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].timestamp < targetTimestamp) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0) {
    const prevDist = Math.abs(samples[lo - 1].timestamp - targetTimestamp);
    const currDist = Math.abs(samples[lo].timestamp - targetTimestamp);
    if (prevDist <= currDist) return lo - 1;
  }
  return lo;
}
