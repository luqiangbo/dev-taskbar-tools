import { memo, useMemo } from "react";
import { computeRulerTicks } from "./selectionRulerGeometry";

interface Props {
  x: number;
  y: number;
  width: number;
  height: number;
  unitWidth: number;
  unitHeight: number;
}

const RULER_THICKNESS = 18;

export const SelectionRuler = memo(function SelectionRuler({
  x,
  y,
  width,
  height,
  unitWidth,
  unitHeight,
}: Props) {
  const horizontal = useMemo(() => computeRulerTicks(width, unitWidth), [width, unitWidth]);
  const vertical = useMemo(() => computeRulerTicks(height, unitHeight), [height, unitHeight]);
  if (width < 40 || height < 40) return null;

  const topOutside = y >= RULER_THICKNESS + 6;
  const leftOutside = x >= RULER_THICKNESS + 6;
  const topY = topOutside ? y - RULER_THICKNESS - 2 : y + 2;
  const leftX = leftOutside ? x - RULER_THICKNESS - 2 : x + 2;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        pointerEvents: "none",
        zIndex: 15,
      }}
    >
      <svg
        width={width}
        height={RULER_THICKNESS}
        style={{
          position: "fixed",
          left: x,
          top: topY,
          background: "rgba(18, 22, 28, 0.72)",
          borderRadius: 3,
        }}
      >
        {horizontal.ticks.map((tick) => (
          <g key={tick.value}>
            <line
              x1={tick.offset}
              x2={tick.offset}
              y1={tick.major ? 4 : 10}
              y2={RULER_THICKNESS}
              stroke="rgba(255,255,255,0.72)"
              strokeWidth={1}
            />
            {tick.major && tick.offset + 24 < width && (
              <text
                x={tick.offset + 3}
                y={10}
                fill="rgba(255,255,255,0.88)"
                fontSize={9}
                fontFamily="monospace"
              >
                {tick.value}
              </text>
            )}
          </g>
        ))}
      </svg>
      <svg
        width={RULER_THICKNESS}
        height={height}
        style={{
          position: "fixed",
          left: leftX,
          top: y,
          background: "rgba(18, 22, 28, 0.72)",
          borderRadius: 3,
        }}
      >
        {vertical.ticks.map((tick) => (
          <g key={tick.value}>
            <line
              y1={tick.offset}
              y2={tick.offset}
              x1={tick.major ? 4 : 10}
              x2={RULER_THICKNESS}
              stroke="rgba(255,255,255,0.72)"
              strokeWidth={1}
            />
            {tick.major && tick.offset + 14 < height && (
              <text
                x={2}
                y={tick.offset + 9}
                fill="rgba(255,255,255,0.88)"
                fontSize={8}
                fontFamily="monospace"
              >
                {tick.value}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
});
