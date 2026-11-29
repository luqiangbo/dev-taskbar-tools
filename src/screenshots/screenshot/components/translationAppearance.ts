import type { OcrResult, OcrTextBlock } from "../../../api/screenshotTypes";
import type { TranslationBlock } from "../../../api/translation";
import type { TranslationParagraph, TranslationRect } from "./translationParagraphs";

export const TRANSLATION_FONT = '"Microsoft YaHei", "Yu Gothic", "Malgun Gothic", sans-serif';
import {
  harmonizeMenuLayouts,
  layoutTranslationText,
  type MenuHarmonizeEntry,
  type TranslationTextLayout,
} from "./translationTextLayout";
export { fitTranslationText } from "./translationTextLayout";
export type { TranslationTextLayout } from "./translationTextLayout";

export interface TranslationPair {
  id: number;
  original: string;
  translated: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TranslationAppearance {
  canvas: HTMLCanvasElement;
  result: OcrResult;
  layouts: TranslationTextLayout[];
  pairs: TranslationPair[];
}

export interface SampledTranslationStyle {
  background: string;
  bgRgb: [number, number, number];
  gradient: { top: string; bottom: string } | null;
  color: string;
  fontWeight: number;
  inkRect: TranslationRect | null;
}

function relativeLuminance(r: number, g: number, b: number) {
  const channel = (value: number) => {
    const s = value / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(a: readonly number[], b: readonly number[]) {
  const l1 = relativeLuminance(a[0], a[1], a[2]);
  const l2 = relativeLuminance(b[0], b[1], b[2]);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function medianRgb(channels: [number[], number[], number[]]): [number, number, number] {
  return channels.map(
    (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)],
  ) as [number, number, number];
}

function sampleEdgeBandRgb(
  image: { width: number; height: number; data: ArrayLike<number> },
  rect: TranslationRect,
) {
  const all: [number[], number[], number[]] = [[], [], []];
  const top: [number[], number[], number[]] = [[], [], []];
  const bottom: [number[], number[], number[]] = [[], [], []];
  const sampleInto = (x: number, y: number, target?: [number[], number[], number[]]) => {
    x = Math.max(0, Math.min(image.width - 1, Math.round(x)));
    y = Math.max(0, Math.min(image.height - 1, Math.round(y)));
    const offset = (y * image.width + x) * 4;
    for (let channel = 0; channel < 3; channel++) {
      const value = image.data[offset + channel];
      all[channel].push(value);
      target?.[channel].push(value);
    }
  };
  for (let i = 0; i <= 24; i++) {
    sampleInto(rect.x + (rect.width * i) / 24, rect.y - 2, top);
    sampleInto(rect.x + (rect.width * i) / 24, rect.y + rect.height + 2, bottom);
    sampleInto(rect.x - 2, rect.y + (rect.height * i) / 24);
    sampleInto(rect.x + rect.width + 2, rect.y + (rect.height * i) / 24);
  }
  const bgRgb = medianRgb(all);
  const topRgb = medianRgb(top);
  const bottomRgb = medianRgb(bottom);
  const edgeDiff = Math.hypot(
    topRgb[0] - bottomRgb[0],
    topRgb[1] - bottomRgb[1],
    topRgb[2] - bottomRgb[2],
  );
  const gradient =
    edgeDiff >= 14 && edgeDiff <= 96
      ? { top: `rgb(${topRgb.join(", ")})`, bottom: `rgb(${bottomRgb.join(", ")})` }
      : null;
  return { bgRgb, gradient };
}

export function sampleTranslationBackground(
  image: { width: number; height: number; data: ArrayLike<number> },
  rect: TranslationRect,
) {
  const { bgRgb: rgb } = sampleEdgeBandRgb(image, rect);
  const luminance = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
  return { background: `rgb(${rgb.join(", ")})`, color: luminance > 140 ? "#171717" : "#ffffff" };
}

export function sampleTranslationStyle(
  image: { width: number; height: number; data: ArrayLike<number> },
  rect: TranslationRect,
): SampledTranslationStyle {
  const { bgRgb: bg, gradient } = sampleEdgeBandRgb(image, rect);
  const bgLuminance = bg[0] * 0.2126 + bg[1] * 0.7152 + bg[2] * 0.0722;
  const fallbackRgb: [number, number, number] = bgLuminance > 140 ? [23, 23, 23] : [255, 255, 255];
  const fallbackColor = bgLuminance > 140 ? "#171717" : "#ffffff";
  const background = `rgb(${bg.join(", ")})`;

  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(image.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(image.height, Math.ceil(rect.y + rect.height));
  const spanW = x1 - x0;
  const spanH = y1 - y0;
  if (spanW < 2 || spanH < 2) {
    return { background, bgRgb: bg, gradient, color: fallbackColor, fontWeight: 400, inkRect: null };
  }

  const stride = spanW * spanH > 20_000 ? 2 : 1;
  let maxDist = 0;
  for (let y = y0; y < y1; y += stride) {
    for (let x = x0; x < x1; x += stride) {
      const offset = (y * image.width + x) * 4;
      const dist = Math.hypot(
        image.data[offset] - bg[0],
        image.data[offset + 1] - bg[1],
        image.data[offset + 2] - bg[2],
      );
      if (dist > maxDist) maxDist = dist;
    }
  }
  if (maxDist < 36) {
    return { background, bgRgb: bg, gradient, color: fallbackColor, fontWeight: 400, inkRect: null };
  }

  const inkThreshold = Math.max(28, maxDist * 0.38);
  const colorThreshold = Math.max(40, maxDist * 0.65);
  let minX = x1;
  let maxX = x0;
  let minY = y1;
  let maxY = y0;
  let inkSamples = 0;
  const fgChannels: [number[], number[], number[]] = [[], [], []];

  for (let y = y0; y < y1; y += stride) {
    for (let x = x0; x < x1; x += stride) {
      const offset = (y * image.width + x) * 4;
      const r = image.data[offset];
      const g = image.data[offset + 1];
      const b = image.data[offset + 2];
      const dist = Math.hypot(r - bg[0], g - bg[1], b - bg[2]);
      if (dist >= inkThreshold) {
        inkSamples += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (dist >= colorThreshold) {
          fgChannels[0].push(r);
          fgChannels[1].push(g);
          fgChannels[2].push(b);
        }
      }
    }
  }

  const inkWidth = maxX - minX + stride;
  const inkHeight = maxY - minY + stride;
  const inkRect =
    inkSamples > 0 && inkWidth >= 2 && inkHeight >= 2
      ? {
          x: minX,
          y: minY,
          width: Math.min(rect.width, inkWidth),
          height: Math.min(rect.height, inkHeight),
        }
      : null;

  let color = fallbackColor;
  if (fgChannels[0].length > 0) {
    const fgRgb = medianRgb(fgChannels);
    if (contrastRatio(fgRgb, bg) >= 2.6) {
      color = `rgb(${fgRgb.join(", ")})`;
    } else {
      const blended = fgRgb.map((channel, index) =>
        Math.round(channel * 0.5 + fallbackRgb[index] * 0.5),
      );
      color =
        contrastRatio(blended, bg) >= 2.6 ? `rgb(${blended.join(", ")})` : fallbackColor;
    }
  }

  const inkArea = inkRect ? (inkRect.width * inkRect.height) / (stride * stride) : 0;
  const fillRatio = inkArea > 0 ? inkSamples / inkArea : 0;
  const fontWeight = fillRatio >= 0.42 && (inkRect?.height ?? 0) >= 10 ? 600 : 400;

  return { background, bgRgb: bg, gradient, color, fontWeight, inkRect };
}

/**
 * Probes clean matching background pixels immediately to the right of a single-line
 * OCR box so narrow menu/button translations can safely expand without colliding
 * with neighboring text or UI icons.
 */
export function probeRightWhitespace(
  image: { width: number; height: number; data: ArrayLike<number> },
  rect: TranslationRect,
  neighbors: readonly TranslationRect[],
  bgRgb: readonly [number, number, number],
): number {
  const startX = Math.ceil(rect.x + rect.width);
  if (startX >= image.width - 2) return 0;
  let limitX = Math.min(image.width - 2, Math.round(startX + Math.min(rect.width * 0.85, 140)));
  for (const neighbor of neighbors) {
    const verticalOverlap =
      neighbor.y < rect.y + rect.height + 2 && neighbor.y + neighbor.height > rect.y - 2;
    if (verticalOverlap && neighbor.x >= startX - 2) {
      limitX = Math.min(limitX, Math.floor(neighbor.x - 4));
    }
  }
  if (limitX <= startX) return 0;
  const y0 = Math.max(0, Math.floor(rect.y + 1));
  const y1 = Math.min(image.height - 1, Math.ceil(rect.y + rect.height - 1));
  const stepY = Math.max(1, Math.floor((y1 - y0) / 8));
  let cleanX = startX;
  for (let x = startX; x < limitX; x++) {
    let columnClean = true;
    for (let y = y0; y <= y1; y += stepY) {
      const offset = (y * image.width + x) * 4;
      const dist = Math.hypot(
        image.data[offset] - bgRgb[0],
        image.data[offset + 1] - bgRgb[1],
        image.data[offset + 2] - bgRgb[2],
      );
      if (dist > 24) {
        columnClean = false;
        break;
      }
    }
    if (!columnClean) break;
    cleanX = x + 1;
  }
  return Math.max(0, cleanX - startX);
}

/**
 * Tightens an OCR detection box to the real character ink pixels so native DOM
 * text selection highlights hug the visible text closely without padded borders.
 */
export function refineOcrBlockInkRect(
  image: { width: number; height: number; data: ArrayLike<number> },
  block: OcrTextBlock,
): OcrTextBlock {
  const x = Math.max(0, Math.min(image.width, block.x));
  const y = Math.max(0, Math.min(image.height, block.y));
  const width = Math.min(image.width - x, block.width);
  const height = Math.min(image.height - y, block.height);
  if (width < 4 || height < 4) return block;
  const { inkRect } = sampleTranslationStyle(image, { x, y, width, height });
  if (!inkRect) return block;
  // Reject degenerate ink boxes (e.g. partial highlight or noisy artifact)
  if (inkRect.width < width * 0.35 || inkRect.height < height * 0.35) return block;
  const pad = 1;
  const refinedX = Math.max(x, inkRect.x - pad);
  const refinedY = Math.max(y, inkRect.y - pad);
  const refinedRight = Math.min(x + width, inkRect.x + inkRect.width + pad);
  const refinedBottom = Math.min(y + height, inkRect.y + inkRect.height + pad);
  return {
    ...block,
    x: refinedX,
    y: refinedY,
    width: Math.max(2, refinedRight - refinedX),
    height: Math.max(2, refinedBottom - refinedY),
  };
}

function paintMask(
  context: CanvasRenderingContext2D,
  mask: {
    x: number;
    y: number;
    width: number;
    height: number;
    background: string;
    gradient: { top: string; bottom: string } | null;
  },
) {
  context.save();
  // Soft 1–2.5px feathered halo blends the erased patch seamlessly into surrounding UI edges.
  const feather = Math.min(2.5, Math.max(1, Math.min(mask.width, mask.height) * 0.16));
  context.shadowColor = mask.background;
  context.shadowBlur = feather;
  context.shadowOffsetX = 0;
  context.shadowOffsetY = 0;
  if (mask.gradient && typeof context.createLinearGradient === "function") {
    const gradient = context.createLinearGradient(
      mask.x,
      mask.y,
      mask.x,
      mask.y + mask.height,
    );
    gradient.addColorStop(0, mask.gradient.top);
    gradient.addColorStop(1, mask.gradient.bottom);
    context.fillStyle = gradient;
  } else {
    context.fillStyle = mask.background;
  }
  context.fillRect(mask.x, mask.y, mask.width, mask.height);
  context.restore();
}

function paintPill(
  context: CanvasRenderingContext2D,
  pill: NonNullable<TranslationTextLayout["pill"]>,
) {
  const radius = Math.min(5, pill.height / 2, pill.width / 2);
  context.save();
  context.shadowColor = "rgba(0, 0, 0, 0.12)";
  context.shadowBlur = 4;
  context.shadowOffsetX = 0;
  context.shadowOffsetY = 1;
  context.beginPath();
  if (typeof context.roundRect === "function") {
    context.roundRect(pill.x, pill.y, pill.width, pill.height, radius);
  } else {
    context.rect(pill.x, pill.y, pill.width, pill.height);
  }
  context.fillStyle = pill.background;
  if (typeof context.fill === "function") context.fill();
  else context.fillRect(pill.x, pill.y, pill.width, pill.height);
  context.shadowColor = "transparent";
  context.shadowBlur = 0;
  if (typeof context.stroke === "function") {
    context.lineWidth = 1;
    context.strokeStyle = pill.border;
    context.stroke();
  }
  context.restore();
}

function clampRect(rect: TranslationRect, maxW: number, maxH: number): TranslationRect {
  const x = Math.max(0, Math.min(maxW, rect.x));
  const y = Math.max(0, Math.min(maxH, rect.y));
  const width = Math.min(maxW - x, rect.width);
  const height = Math.min(maxH - y, rect.height);
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) {
    throw new Error("OCR 文字坐标无效，请重新识别");
  }
  return { x, y, width, height };
}

export function buildTranslationAppearance(
  base: HTMLCanvasElement,
  original: OcrResult,
  translated: TranslationBlock[],
  paragraphs?: readonly TranslationParagraph[],
  scale = 1,
): TranslationAppearance {
  const translations = new Map(translated.map((block) => [block.id, block]));
  const canvas = document.createElement("canvas");
  canvas.width = base.width;
  canvas.height = base.height;
  const context = canvas.getContext("2d");
  const source = base.getContext("2d");
  if (!context || !source) throw new Error("译文画布不可用，请重试");
  const pixels = source.getImageData(0, 0, base.width, base.height);
  context.drawImage(base, 0, 0);

  const items: TranslationParagraph[] = paragraphs
    ? [...paragraphs]
    : original.blocks
        .map((block, id) => ({ block, id }))
        .filter(({ block }) => block.text.trim().length > 0)
        .map(({ block, id }) => {
          const rect = { x: block.x, y: block.y, width: block.width, height: block.height };
          return {
            id,
            text: block.text,
            rect,
            memberRects: [rect],
            memberIds: [id],
            lineHeight: block.height,
            isMultiLine: false,
          };
        });

  const allRects = items.map((item) => clampRect(item.rect, base.width, base.height));
  const minReadableFontSize = 10.5 * Math.max(1, scale);
  const canvasBounds = { width: base.width, height: base.height };
  const prepared: Array<{
    item: TranslationParagraph;
    text: string;
    displayOriginal: string;
    rect: TranslationRect;
    style: SampledTranslationStyle;
    harmonizeEntry: MenuHarmonizeEntry;
  }> = [];

  items.forEach((item, index) => {
    const translatedBlock = translations.get(item.id);
    const text = translatedBlock?.text;
    if (!text?.trim()) throw new Error("译文文字块不完整，请重试");
    const displayOriginal = translatedBlock?.fixedSource?.trim() || item.text;
    const rect = allRects[index];
    const sampleRect = clampRect(item.memberRects[0] ?? rect, base.width, base.height);
    const style = sampleTranslationStyle(pixels, sampleRect);
    const weight = style.fontWeight;
    const neighbors = allRects.filter((_, otherIndex) => otherIndex !== index);
    const extraRightWidth = item.isMultiLine
      ? 0
      : probeRightWhitespace(pixels, rect, neighbors, style.bgRgb);
    const bgLuminance =
      style.bgRgb[0] * 0.2126 + style.bgRgb[1] * 0.7152 + style.bgRgb[2] * 0.0722;
    const pillStyle = {
      background: `rgba(${style.bgRgb.join(", ")}, 0.94)`,
      border: bgLuminance > 140 ? "rgba(15, 23, 42, 0.18)" : "rgba(255, 255, 255, 0.24)",
    };

    const measure = (value: string, size: number) => {
      context.font = `${weight} ${size}px ${TRANSLATION_FONT}`;
      return context.measureText(value).width;
    };
    const metrics = (value: string, size: number) => {
      context.font = `${weight} ${size}px ${TRANSLATION_FONT}`;
      const m = context.measureText(value);
      return {
        ascent: m.actualBoundingBoxAscent,
        descent: m.actualBoundingBoxDescent,
        fontAscent: m.fontBoundingBoxAscent ?? size * 0.8,
        fontDescent: m.fontBoundingBoxDescent ?? size * 0.2,
      };
    };
    const buildLayout = (maxFontSizeOverride?: number): TranslationTextLayout => ({
      ...layoutTranslationText(item.text, text, rect, measure, metrics, {
        inkRect: style.inkRect,
        fontWeight: weight,
        sourceLineHeight: item.lineHeight,
        extraRightWidth,
        isParagraph: item.isMultiLine,
        maxFontSizeOverride,
        minReadableFontSize,
        canvasBounds,
        pillStyle,
      }),
      color: style.color,
    });

    const initialLayout = buildLayout();
    prepared.push({
      item,
      text,
      displayOriginal,
      rect,
      style,
      harmonizeEntry: {
        rect,
        isParagraph: item.isMultiLine,
        layout: initialLayout,
        refit: (maxFontSize) => buildLayout(maxFontSize),
      },
    });
  });

  // Harmonize font sizes across vertically stacked sibling menu/list items before painting.
  const layouts = harmonizeMenuLayouts(prepared.map((entry) => entry.harmonizeEntry));
  const blocks: OcrResult["blocks"] = [];
  const pairs: TranslationPair[] = [];
  const masks: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    background: string;
    gradient: { top: string; bottom: string } | null;
  }> = [];

  prepared.forEach(({ item, text, displayOriginal, rect, style }, index) => {
    const layout = layouts[index];
    // Mask every original member line tightly (so neighboring icons outside a short last line stay intact).
    for (const rawMember of item.memberRects) {
      const member = clampRect(rawMember, base.width, base.height);
      const memberStyle =
        item.memberRects.length === 1 ? style : sampleTranslationStyle(pixels, member);
      masks.push({
        ...member,
        background: memberStyle.background,
        gradient: memberStyle.gradient,
      });
    }
    // If single-line text safely expanded into verified right whitespace (without a floating pill),
    // cover that expanded strip too.
    const expandedRight = !layout.pill ? layout.x + layout.width - (rect.x + rect.width) : 0;
    if (expandedRight > 1) {
      masks.push({
        x: rect.x + rect.width,
        y: rect.y,
        width: Math.min(base.width - (rect.x + rect.width), expandedRight),
        height: rect.height,
        background: style.background,
        gradient: style.gradient,
      });
    }

    const sourceBlock = original.blocks[item.memberIds[0]] ?? original.blocks[0];
    blocks.push({
      ...(sourceBlock ?? { confidence: 1 }),
      x: layout.x,
      y: layout.y,
      width: layout.width,
      height: layout.height,
      text: layout.lines.join("\n"),
    });
    const pairLeft = Math.min(rect.x, layout.pill?.x ?? layout.x);
    const pairTop = Math.min(rect.y, layout.pill?.y ?? layout.y);
    const pairRight = Math.max(
      rect.x + rect.width,
      layout.pill ? layout.pill.x + layout.pill.width : layout.x + layout.width,
    );
    const pairBottom = Math.max(
      rect.y + rect.height,
      layout.pill ? layout.pill.y + layout.pill.height : layout.y + layout.height,
    );
    pairs.push({
      id: item.id,
      original: displayOriginal,
      translated: text,
      x: pairLeft,
      y: pairTop,
      width: pairRight - pairLeft,
      height: pairBottom - pairTop,
    });
  });

  // Paint every mask before any pill or text, so adjacent OCR boxes cannot erase a
  // translated neighbor. This canvas is immutable after publication.
  for (const mask of masks) {
    paintMask(context, mask);
  }
  for (const layout of layouts) {
    if (layout.pill) paintPill(context, layout.pill);
  }
  for (const layout of layouts) {
    context.save();
    context.beginPath();
    context.rect(layout.x, layout.y, layout.width, layout.height);
    context.clip();
    context.font = `${layout.fontWeight ?? 400} ${layout.fontSize}px ${TRANSLATION_FONT}`;
    context.fillStyle = layout.color;
    context.textBaseline = "alphabetic";
    layout.lines.forEach((line, index) =>
      context.fillText(line, layout.x, layout.y + layout.baseline + index * layout.lineHeight),
    );
    context.restore();
  }
  return {
    canvas,
    layouts,
    pairs,
    result: { ...original, blocks, text: blocks.map((block) => block.text).join("\n") },
  };
}

export function translationExportBackground(
  original: HTMLCanvasElement | null,
  translated: TranslationAppearance | null,
  visible: boolean,
) {
  return visible && translated ? translated.canvas : original;
}
