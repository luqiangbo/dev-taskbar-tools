import type { OcrResult } from "../../../api/screenshotTypes";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PinOcrText } from "../hooks/usePinOcr";
import {
  refineOcrBlockInkRect,
  TRANSLATION_FONT,
  type TranslationPair,
  type TranslationTextLayout,
} from "./translationAppearance";
import bilingualStyles from "./OcrHoverCard.module.scss";

function ocrBlockSuffix(
  current: OcrResult["blocks"][number],
  next: OcrResult["blocks"][number] | undefined,
): string {
  if (!next) return "";
  const currentCenterY = current.y + current.height / 2;
  const nextCenterY = next.y + next.height / 2;
  const tolerance = Math.max(current.height, next.height) * 0.55;
  if (Math.abs(nextCenterY - currentCenterY) <= tolerance && next.x >= current.x) {
    return " ";
  }
  return "\n";
}

function TranslatedSelectionText({
  layout,
  width,
  height,
  suffix,
  hovered,
  onHover,
}: {
  layout: TranslationTextLayout;
  width: number;
  height: number;
  suffix: string;
  hovered?: boolean;
  onHover?: (entering: boolean) => void;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const span = ref.current;
    if (!span) return;
    const fit = () => {
      const scale = span.getBoundingClientRect().width / layout.width;
      span.style.fontSize = `${layout.fontSize * scale}px`;
      span.style.lineHeight = `${layout.lineHeight * scale}px`;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(span);
    return () => observer.disconnect();
  }, [layout]);
  return (
    <span
      ref={ref}
      data-pin-ocr
      className={hovered ? bilingualStyles.hoveredBlock : undefined}
      onPointerEnter={(event) => {
        if (event.buttons === 0) onHover?.(true);
      }}
      onPointerLeave={() => onHover?.(false)}
      style={{
        position: "absolute",
        left: `${(layout.x / width) * 100}%`,
        top: `${((layout.y + layout.selectionOffsetY) / height) * 100}%`,
        width: `${(layout.width / width) * 100}%`,
        height: `${(layout.height / height) * 100}%`,
        fontFamily: TRANSLATION_FONT,
        fontWeight: layout.fontWeight ?? 400,
        whiteSpace: "pre",
        color: "transparent",
        cursor: "text",
        userSelect: "text",
      }}
    >
      {layout.lines.join("\n")}
      {suffix}
    </span>
  );
}

export function selectedOcrText(): string {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return "";
  const element = (node: Node | null) => (node instanceof Element ? node : node?.parentElement);
  const start = element(selection.anchorNode)?.closest("[data-ocr-selection]");
  const end = element(selection.focusNode)?.closest("[data-ocr-selection]");
  return start && start === end ? selection.toString() : "";
}

export function OcrSelectionLayer({
  result,
  width,
  height,
  layouts,
  pairs,
  baseCanvas,
  onHoverPairChange,
}: {
  result: OcrResult;
  width: number;
  height: number;
  layouts?: TranslationTextLayout[];
  pairs?: readonly TranslationPair[];
  baseCanvas?: HTMLCanvasElement | null;
  onHoverPairChange?: (pair: TranslationPair | null) => void;
}) {
  const [hoveredPairIndex, setHoveredPairIndex] = useState<number | null>(null);
  const hoverTimer = useRef<number | null>(null);
  const onHoverPairChangeRef = useRef(onHoverPairChange);
  onHoverPairChangeRef.current = onHoverPairChange;

  useEffect(() => {
    setHoveredPairIndex(null);
    onHoverPairChangeRef.current?.(null);
    return () => {
      if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
      onHoverPairChangeRef.current?.(null);
      if (selectedOcrText()) window.getSelection()?.removeAllRanges();
    };
  }, [result, layouts]);

  const refinedBlocks = useMemo(() => {
    if (layouts || !baseCanvas) return result.blocks;
    try {
      const ctx = baseCanvas.getContext("2d");
      if (!ctx || baseCanvas.width <= 0 || baseCanvas.height <= 0) return result.blocks;
      const pixels = ctx.getImageData(0, 0, baseCanvas.width, baseCanvas.height);
      return result.blocks.map((block) => refineOcrBlockInkRect(pixels, block));
    } catch {
      return result.blocks;
    }
  }, [layouts, baseCanvas, result.blocks]);

  const scheduleHover = (index: number | null) => {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
    if (index === null) {
      onHoverPairChangeRef.current?.(null);
      setHoveredPairIndex(null);
      return;
    }
    onHoverPairChangeRef.current?.(pairs?.[index] ?? null);
    hoverTimer.current = window.setTimeout(() => {
      hoverTimer.current = null;
      if (!selectedOcrText()) setHoveredPairIndex(index);
    }, 180);
  };

  const hoveredPair =
    hoveredPairIndex !== null && pairs && pairs[hoveredPairIndex] ? pairs[hoveredPairIndex] : null;

  return (
    <div
      data-ocr-selection
      className="ocr-selection-layer"
      onPointerDown={(event) => {
        event.stopPropagation();
        scheduleHover(null);
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {layouts
        ? layouts.map((layout, index) => (
            <TranslatedSelectionText
              key={index}
              layout={layout}
              width={width}
              height={height}
              hovered={hoveredPairIndex === index}
              onHover={(entering) => scheduleHover(entering ? index : null)}
              suffix={
                index < layouts.length - 1
                  ? ocrBlockSuffix(
                      result.blocks[index] ?? { ...layout, text: "", confidence: 1 },
                      result.blocks[index + 1],
                    )
                  : ""
              }
            />
          ))
        : refinedBlocks.map((block, index) => (
            <PinOcrText
              key={index}
              block={block}
              width={width}
              height={height}
              suffix={ocrBlockSuffix(block, refinedBlocks[index + 1])}
            />
          ))}
      {hoveredPair && (() => {
        const placeBelow = hoveredPair.y / Math.max(1, height) < 0.28;
        const leftPercent = Math.max(2, Math.min(64, (hoveredPair.x / width) * 100));
        return (
          <div
            className={bilingualStyles.hoverCard}
            style={
              placeBelow
                ? {
                    left: `${leftPercent}%`,
                    top: `calc(${((hoveredPair.y + hoveredPair.height) / height) * 100}% + 8px)`,
                  }
                : {
                    left: `${leftPercent}%`,
                    bottom: `calc(${((height - hoveredPair.y) / height) * 100}% + 8px)`,
                  }
            }
          >
            <div className={bilingualStyles.hoverOriginal}>{hoveredPair.original}</div>
            <div className={bilingualStyles.hoverTranslated}>{hoveredPair.translated}</div>
            <div className={bilingualStyles.hoverHint}>
              <kbd>C</kbd> 复制译文 · <kbd>Shift+C</kbd> 复制原文
            </div>
          </div>
        );
      })()}
    </div>
  );
}
