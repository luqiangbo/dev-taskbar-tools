import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePageActive } from "./PageActivity";
import { useTheme } from "../ThemeContext";
import { resolveThemePalette } from "../themePalette";
import { formatSpeed } from "../utils/format";
import type { DashboardSample } from "./dashboardTelemetry";
import {
  buildSeriesSegments,
  buildSmoothAreaPath,
  buildSmoothLinePath,
  computeYAxisMax,
  findNearestSampleIndex,
  formatChartTime,
  type SampleKey,
} from "./metricTrendGeometry";
import styles from "./components.module.scss";

interface SeriesDefinition {
  key: SampleKey;
  name: string;
  color: string;
}

const Y_STEPS = 4;
const PLOT_TOP = 34;
const PLOT_RIGHT = 14;
const PLOT_BOTTOM = 26;

function MetricTrendChart({
  title,
  samples,
  series,
  percent = false,
}: {
  title: string;
  samples: DashboardSample[];
  series: SeriesDefinition[];
  percent?: boolean;
}) {
  const active = usePageActive();
  const containerRef = useRef<HTMLDivElement>(null);
  const { preset, resolved } = useTheme();
  const chartUid = useId().replace(/[^a-zA-Z0-9_-]/g, "");

  const [size, setSize] = useState({ width: 0, height: 230 });
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [hiddenKeys, setHiddenKeys] = useState<ReadonlySet<SampleKey>>(() => new Set());

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;
    const sync = () => {
      const nextWidth = Math.round(container.clientWidth);
      const nextHeight = Math.round(container.clientHeight) || 230;
      setSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(container);
    return () => observer.disconnect();
  }, [active]);

  const palette = useMemo(() => resolveThemePalette(preset, resolved), [preset, resolved]);
  const textColor = palette["text-secondary"];
  const primaryText = palette["text-primary"];
  const lineColor = palette["glass-border"];
  const surfaceBg = palette["surface-base"];

  const visibleSeries = useMemo(
    () => series.filter((item) => !hiddenKeys.has(item.key)),
    [series, hiddenKeys],
  );

  const toggleSeries = useCallback((key: SampleKey) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const layout = useMemo(() => {
    const width = Math.max(240, size.width);
    const height = Math.max(140, size.height);
    const plotLeft = percent ? 44 : 68;
    const plotWidth = Math.max(40, width - plotLeft - PLOT_RIGHT);
    const plotHeight = Math.max(40, height - PLOT_TOP - PLOT_BOTTOM);
    const baselineY = PLOT_TOP + plotHeight;

    let maxVal = 0;
    if (!percent) {
      for (const sample of samples) {
        for (const item of visibleSeries) {
          const v = sample[item.key];
          if (v !== null && v !== undefined && Number.isFinite(v) && v > maxVal) {
            maxVal = v;
          }
        }
      }
    }
    const yMax = computeYAxisMax(maxVal, percent, Y_STEPS);
    const minTs = samples[0]?.timestamp ?? 0;
    const maxTs = samples[samples.length - 1]?.timestamp ?? minTs + 1;
    const showSeconds = maxTs - minTs < 30 * 60 * 1000;

    const yTicks = Array.from({ length: Y_STEPS + 1 }, (_, i) => {
      const value = (yMax / Y_STEPS) * i;
      const y = baselineY - (i / Y_STEPS) * plotHeight;
      return {
        value,
        y,
        label: percent ? `${Math.round(value)}%` : formatSpeed(value),
      };
    });

    const xTickCount = Math.max(2, Math.min(6, Math.floor(plotWidth / 96)));
    const xTicks =
      samples.length === 0
        ? []
        : Array.from({ length: xTickCount }, (_, i) => {
            const ratio = xTickCount === 1 ? 0.5 : i / (xTickCount - 1);
            const ts = minTs + (maxTs - minTs) * ratio;
            return {
              x: plotLeft + ratio * plotWidth,
              label: formatChartTime(ts, showSeconds),
              anchor:
                i === 0
                  ? ("start" as const)
                  : i === xTickCount - 1
                    ? ("end" as const)
                    : ("middle" as const),
            };
          });

    const renderedSeries = visibleSeries.map((item) => {
      const segments = buildSeriesSegments(
        samples,
        item.key,
        minTs,
        maxTs,
        yMax,
        plotLeft,
        PLOT_TOP,
        plotWidth,
        plotHeight,
      );
      return {
        ...item,
        segments,
        linePaths: segments.map(buildSmoothLinePath),
        areaPaths: segments.map((seg) => buildSmoothAreaPath(seg, baselineY)),
      };
    });

    return {
      width,
      height,
      plotLeft,
      plotWidth,
      plotHeight,
      baselineY,
      yMax,
      minTs,
      maxTs,
      yTicks,
      xTicks,
      renderedSeries,
    };
  }, [percent, samples, size.height, size.width, visibleSeries]);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<SVGSVGElement>) => {
      if (samples.length === 0) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const localX = event.clientX - rect.left;
      if (localX < layout.plotLeft - 8 || localX > layout.plotLeft + layout.plotWidth + 8) {
        setHoverIndex(null);
        return;
      }
      const ratio = Math.max(0, Math.min(1, (localX - layout.plotLeft) / layout.plotWidth));
      const targetTs = layout.minTs + ratio * Math.max(1, layout.maxTs - layout.minTs);
      setHoverIndex(findNearestSampleIndex(samples, targetTs));
    },
    [layout.maxTs, layout.minTs, layout.plotLeft, layout.plotWidth, samples],
  );

  const handlePointerLeave = useCallback(() => setHoverIndex(null), []);

  const hoveredSample =
    hoverIndex !== null && hoverIndex >= 0 && hoverIndex < samples.length
      ? samples[hoverIndex]
      : null;

  const hoverX = useMemo(() => {
    if (!hoveredSample) return null;
    const ratio =
      samples.length <= 1
        ? 0.5
        : (hoveredSample.timestamp - layout.minTs) / Math.max(1, layout.maxTs - layout.minTs);
    return layout.plotLeft + Math.max(0, Math.min(1, ratio)) * layout.plotWidth;
  }, [hoveredSample, layout.maxTs, layout.minTs, layout.plotLeft, layout.plotWidth, samples.length]);

  const tooltipFlipLeft = hoverX !== null && hoverX > layout.plotLeft + layout.plotWidth * 0.62;

  return (
    <div
      ref={containerRef}
      className={styles.trendChart}
      role="img"
      aria-label={`${title}动态折线图`}
      style={{ position: "relative", userSelect: "none" }}
    >
      {/* Top-right interactive legend */}
      <div
        style={{
          position: "absolute",
          top: 2,
          right: 4,
          display: "flex",
          alignItems: "center",
          gap: 14,
          zIndex: 2,
        }}
      >
        {series.map((item) => {
          const hidden = hiddenKeys.has(item.key);
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => toggleSeries(item.key)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: 0,
                border: "none",
                background: "transparent",
                color: textColor,
                fontSize: 12,
                fontWeight: 500,
                cursor: "pointer",
                opacity: hidden ? 0.38 : 1,
              }}
            >
              <span
                style={{
                  width: 12,
                  height: 4,
                  borderRadius: 2,
                  background: item.color,
                  display: "inline-block",
                }}
              />
              {item.name}
            </button>
          );
        })}
      </div>

      {size.width > 0 && (
        <svg
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          style={{ display: "block", overflow: "visible" }}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
        >
          <defs>
            {series.map((item) => (
              <linearGradient
                key={item.key}
                id={`area-${chartUid}-${item.key}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor={item.color}
                  stopOpacity={resolved === "dark" ? 0.28 : 0.18}
                />
                <stop
                  offset="65%"
                  stopColor={item.color}
                  stopOpacity={resolved === "dark" ? 0.16 : 0.1}
                />
                <stop offset="100%" stopColor={item.color} stopOpacity={0} />
              </linearGradient>
            ))}
          </defs>

          {/* Horizontal dashed gridlines + Y labels */}
          {layout.yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={layout.plotLeft}
                x2={layout.plotLeft + layout.plotWidth}
                y1={tick.y}
                y2={tick.y}
                stroke={lineColor}
                strokeWidth={1}
                strokeDasharray={idx === 0 ? undefined : "4 4"}
                strokeOpacity={idx === 0 ? 0.7 : resolved === "dark" ? 0.4 : 0.65}
              />
              <text
                x={layout.plotLeft - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                fill={textColor}
                fontSize={11}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {tick.label}
              </text>
            </g>
          ))}

          {/* X-axis time labels */}
          {layout.xTicks.map((tick, idx) => (
            <text
              key={idx}
              x={tick.x}
              y={layout.baselineY + 17}
              textAnchor={tick.anchor}
              fill={textColor}
              fontSize={11}
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {tick.label}
            </text>
          ))}

          {/* Series area fills & smooth lines */}
          {layout.renderedSeries.map((item) => (
            <g key={item.key}>
              {item.areaPaths.map(
                (area, idx) =>
                  area && (
                    <path
                      key={`a-${idx}`}
                      d={area}
                      fill={`url(#area-${chartUid}-${item.key})`}
                    />
                  ),
              )}
              {item.linePaths.map(
                (line, idx) =>
                  line && (
                    <path
                      key={`l-${idx}`}
                      d={line}
                      fill="none"
                      stroke={item.color}
                      strokeWidth={2.25}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  ),
              )}
              {item.segments.map(
                (seg, idx) =>
                  seg.length === 1 && (
                    <circle
                      key={`p-${idx}`}
                      cx={seg[0].x}
                      cy={seg[0].y}
                      r={3}
                      fill={item.color}
                      stroke={surfaceBg}
                      strokeWidth={1.5}
                    />
                  ),
              )}
            </g>
          ))}

          {/* Hover crosshair & active dots */}
          {hoveredSample && hoverX !== null && (
            <g pointerEvents="none">
              <line
                x1={hoverX}
                x2={hoverX}
                y1={PLOT_TOP}
                y2={layout.baselineY}
                stroke={visibleSeries[0]?.color ?? lineColor}
                strokeWidth={1.25}
                strokeDasharray="4 4"
                strokeOpacity={0.65}
              />
              {visibleSeries.map((item) => {
                const raw = hoveredSample[item.key];
                if (raw === null || raw === undefined || !Number.isFinite(raw)) return null;
                const clamped = Math.max(0, Math.min(layout.yMax, raw));
                const cy = PLOT_TOP + (1 - clamped / Math.max(1e-6, layout.yMax)) * layout.plotHeight;
                return (
                  <circle
                    key={item.key}
                    cx={hoverX}
                    cy={cy}
                    r={4}
                    fill={item.color}
                    stroke={surfaceBg}
                    strokeWidth={2}
                  />
                );
              })}
            </g>
          )}
        </svg>
      )}

      {/* Floating glassmorphic tooltip */}
      {hoveredSample && hoverX !== null && visibleSeries.length > 0 && (
        <div
          style={{
            position: "absolute",
            top: PLOT_TOP + 6,
            left: tooltipFlipLeft ? undefined : Math.min(layout.width - 160, hoverX + 12),
            right: tooltipFlipLeft ? Math.max(8, layout.width - hoverX + 12) : undefined,
            minWidth: 136,
            padding: "10px 12px",
            borderRadius: 10,
            border: `1px solid ${lineColor}`,
            background:
              resolved === "dark" ? "rgba(18, 22, 30, 0.88)" : "rgba(255, 255, 255, 0.92)",
            backdropFilter: "blur(12px)",
            boxShadow: "0 10px 28px rgba(0, 0, 0, 0.22)",
            color: primaryText,
            fontSize: 12,
            pointerEvents: "none",
            zIndex: 3,
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: textColor,
              paddingBottom: 5,
              borderBottom: `1px solid ${lineColor}`,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {formatChartTime(hoveredSample.timestamp, true)}
          </div>
          {visibleSeries.map((item) => {
            const raw = hoveredSample[item.key];
            const formatted =
              raw === null || raw === undefined || !Number.isFinite(raw)
                ? "—"
                : percent
                  ? `${raw.toFixed(1)}%`
                  : formatSpeed(raw);
            return (
              <div
                key={item.key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 18,
                  marginTop: 5,
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 7,
                    color: textColor,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      background: item.color,
                      boxShadow: `0 0 8px ${item.color}`,
                      display: "inline-block",
                    }}
                  />
                  {item.name}
                </span>
                <strong
                  style={{
                    color: primaryText,
                    fontVariantNumeric: "tabular-nums",
                    fontWeight: 600,
                  }}
                >
                  {formatted}
                </strong>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default memo(MetricTrendChart);
