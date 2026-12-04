import { memo, useEffect, useRef } from "react";
import { usePageActive } from "./PageActivity";
import * as echarts from "echarts/core";
import { LineChart, type LineSeriesOption } from "echarts/charts";
import {
  AriaComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  type GridComponentOption,
  type LegendComponentOption,
  type TooltipComponentOption,
} from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import type { ComposeOption, EChartsType } from "echarts/core";
import { useTheme } from "../ThemeContext";
import { resolveThemePalette } from "../themePalette";
import { formatSpeed } from "../utils/format";
import type { DashboardSample } from "./dashboardTelemetry";
import styles from "./components.module.scss";
import { createSettledRenderQueue, windowResizeActivity } from "../windowResizeActivity";

echarts.use([
  LineChart,
  AriaComponent,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  SVGRenderer,
]);

type ChartOption = ComposeOption<
  LineSeriesOption | GridComponentOption | LegendComponentOption | TooltipComponentOption
>;
type SampleKey = "upload" | "download" | "cpu" | "memory";

interface SeriesDefinition {
  key: SampleKey;
  name: string;
  color: string;
}

function formatTooltipTime(timestamp: number): string {
  const date = new Date(timestamp);
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) =>
    ch === "&"
      ? "&amp;"
      : ch === "<"
        ? "&lt;"
        : ch === ">"
          ? "&gt;"
          : ch === '"'
            ? "&quot;"
            : "&#39;",
  );
}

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
  const chartRef = useRef<EChartsType | null>(null);
  const { preset, resolved } = useTheme();

  const latest = useRef({ title, samples, series, percent, preset, resolved });
  latest.current = { title, samples, series, percent, preset, resolved };
  const renderQueue = useRef<ReturnType<typeof createSettledRenderQueue> | null>(null);

  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;
    const chart = echarts.init(container, undefined, { renderer: "svg" });
    chartRef.current = chart;
    let previousWidth = container.clientWidth;
    let previousHeight = container.clientHeight;
    let appliedConfigKey = "";
    const queue = createSettledRenderQueue(windowResizeActivity, () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (!width || !height) return;
      const { title, samples, series, percent, preset, resolved } = latest.current;
      const configKey = `${preset}|${resolved}|${title}|${percent}|${series
        .map((item) => `${item.key}:${item.name}:${item.color}`)
        .join(",")}`;
      if (configKey !== appliedConfigKey) {
        appliedConfigKey = configKey;
        const palette = resolveThemePalette(preset, resolved);
        const textColor = palette["text-secondary"];
        const primaryText = palette["text-primary"];
        const lineColor = palette["glass-border"];
        const surfaceBg = palette["surface-base"];
        const option: ChartOption = {
          animation: false,
          aria: { enabled: true, description: `${title}动态折线图` },
          color: series.map((item) => item.color),
          grid: { left: 10, right: 14, top: 40, bottom: 10, containLabel: true },
          legend: {
            top: 2,
            right: 4,
            icon: "roundRect",
            itemWidth: 12,
            itemHeight: 4,
            itemGap: 16,
            textStyle: { color: textColor, fontSize: 12, fontWeight: 500 },
          },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: resolved === "dark" ? "rgba(18, 22, 30, 0.88)" : "rgba(255, 255, 255, 0.92)",
            borderColor: lineColor,
            borderWidth: 1,
            padding: [10, 12],
            extraCssText:
              "backdrop-filter: blur(12px); border-radius: 10px; box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);",
            textStyle: { color: primaryText, fontSize: 12 },
            axisPointer: {
              type: "line",
              lineStyle: {
                color: series[0]?.color ?? lineColor,
                type: "dashed",
                width: 1.25,
                opacity: 0.65,
              },
            },
            formatter: (rawParams) => {
              const list = Array.isArray(rawParams) ? rawParams : [rawParams];
              const seen = new Map<
                string,
                { name: string; color: string; value: number | null; timestamp: number }
              >();
              for (const entry of list) {
                const name = entry.seriesName ?? "";
                if (!name) continue;
                const pair = Array.isArray(entry.value) ? entry.value : null;
                const timestamp = Number(
                  pair ? pair[0] : (entry as { axisValue?: unknown }).axisValue,
                );
                const numeric = pair ? pair[1] : entry.value;
                const val =
                  numeric === null || numeric === undefined || !Number.isFinite(Number(numeric))
                    ? null
                    : Number(numeric);
                seen.set(name, {
                  name,
                  color: typeof entry.color === "string" ? entry.color : textColor,
                  value: val,
                  timestamp,
                });
              }
              if (seen.size === 0) return "";
              const first = [...seen.values()][0];
              const timeLabel = Number.isFinite(first.timestamp)
                ? formatTooltipTime(first.timestamp)
                : "";
              const rows = [...seen.values()]
                .map((row) => {
                  const formatted =
                    row.value === null
                      ? "—"
                      : percent
                        ? `${row.value.toFixed(1)}%`
                        : formatSpeed(row.value);
                  return `<div style="display:flex;align-items:center;justify-content:space-between;gap:18px;margin-top:5px;">
                    <span style="display:inline-flex;align-items:center;gap:7px;color:${textColor};">
                      <span style="width:8px;height:8px;border-radius:999px;background:${row.color};box-shadow:0 0 8px ${row.color};display:inline-block;"></span>
                      ${escapeHtml(row.name)}
                    </span>
                    <strong style="color:${primaryText};font-variant-numeric:tabular-nums;font-weight:600;">${escapeHtml(formatted)}</strong>
                  </div>`;
                })
                .join("");
              return `<div style="min-width:136px;">
                <div style="font-size:11px;color:${textColor};padding-bottom:5px;border-bottom:1px solid ${lineColor};font-variant-numeric:tabular-nums;">${escapeHtml(timeLabel)}</div>
                ${rows}
              </div>`;
            },
          },
          xAxis: {
            type: "time",
            boundaryGap: [0, 0],
            axisLabel: { color: textColor, fontSize: 11, hideOverlap: true, margin: 10 },
            axisLine: { lineStyle: { color: lineColor, opacity: 0.7 } },
            axisTick: { show: false },
            splitLine: { show: false },
          },
          yAxis: {
            type: "value",
            min: 0,
            max: percent ? 100 : undefined,
            splitNumber: 4,
            axisLabel: {
              color: textColor,
              fontSize: 11,
              margin: 10,
              formatter: (value: number) => (percent ? `${value}%` : formatSpeed(value)),
            },
            splitLine: {
              lineStyle: {
                color: lineColor,
                type: "dashed",
                opacity: resolved === "dark" ? 0.4 : 0.65,
              },
            },
          },
          series: series.map((item) => ({
            name: item.name,
            data: samples.map((sample) => [sample.timestamp, sample[item.key]]),
            type: "line",
            showSymbol: false,
            symbol: "circle",
            symbolSize: 7,
            connectNulls: false,
            smooth: 0.38,
            itemStyle: {
              color: item.color,
              borderColor: surfaceBg,
              borderWidth: 2,
              shadowBlur: 10,
              shadowColor: item.color,
            },
            lineStyle: {
              width: 2.5,
              cap: "round",
              join: "round",
              shadowBlur: resolved === "dark" ? 12 : 6,
              shadowColor: item.color,
              shadowOffsetY: 3,
            },
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: item.color },
                { offset: 0.65, color: item.color },
                { offset: 1, color: "rgba(0, 0, 0, 0)" },
              ]),
              opacity: resolved === "dark" ? 0.28 : 0.18,
            },
            emphasis: {
              focus: "series",
              scale: true,
            },
          })),
        };
        // Let resize consume the pending option so final geometry and data paint together.
        chart.setOption(option, { notMerge: true, lazyUpdate: true });
      } else {
        chart.setOption(
          {
            series: series.map((item) => ({
              name: item.name,
              data: samples.map((sample) => [sample.timestamp, sample[item.key]]),
            })),
          },
          { lazyUpdate: true },
        );
      }
      if (width !== previousWidth || height !== previousHeight) {
        previousWidth = width;
        previousHeight = height;
        chart.resize({ width, height, animation: { duration: 0 } });
      }
    });
    renderQueue.current = queue;
    const observer = new ResizeObserver(() => {
      if (container.clientWidth === previousWidth && container.clientHeight === previousHeight)
        return;
      queue.request();
    });
    observer.observe(container);
    queue.request();
    return () => {
      observer.disconnect();
      queue.dispose();
      renderQueue.current = null;
      chartRef.current = null;
      chart.dispose();
    };
  }, [active]);

  useEffect(() => {
    renderQueue.current?.request();
  }, [samples, series, percent, preset, resolved, title, active]);

  return <div ref={containerRef} className={styles.trendChart} role="img" aria-label={title} />;
}
export default memo(MetricTrendChart);
