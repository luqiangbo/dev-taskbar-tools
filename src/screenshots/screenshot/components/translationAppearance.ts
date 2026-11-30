import type { OcrResult, OcrTextBlock } from "../../../api/screenshotTypes";
import type { TranslationBlock, TranslationLanguage } from "../../../api/translation";
import {
  createFontCalibration,
  labelBodyHeight,
  sourceFontFamilies,
  sourceMask,
  type FontSample,
} from "./translationFontCalibration";
import type { TranslationParagraph, TranslationRect } from "./translationParagraphs";
import { isTranslationUnchanged, stripEmojiAndUiIcons } from "./translationTextFilter";
import {
  areTranslationRowNeighbors,
  estimateTranslationFontSize,
  groupTranslationText,
  layoutTranslationText,
  type TranslationTextLayout,
} from "./translationTextLayout";

export const TRANSLATION_FONT = '"Microsoft YaHei", "Yu Gothic", "Malgun Gothic", sans-serif';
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

type Rgb = [number, number, number];
const MIN_TEXT_CONTRAST = 4.5;
const LATIN_TO_CJK_OPTICAL_SCALE = 0.88;
const CLEAR_TYPE_CHROMA_LIMIT = 24;

function rgbChroma(rgb: readonly number[]) {
  return Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]);
}

function neutralizeClearTypeFringe(rgb: Rgb): Rgb {
  if (rgbChroma(rgb) > CLEAR_TYPE_CHROMA_LIMIT) return rgb;
  const gray = Math.round(rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722);
  return [gray, gray, gray];
}

function ensureReadableContrast(fg: Rgb, bg: Rgb, fallback: Rgb): Rgb {
  if (contrastRatio(fg, bg) >= MIN_TEXT_CONTRAST) return fg;
  if (contrastRatio(fallback, bg) < MIN_TEXT_CONTRAST) return fallback;
  let low = 0;
  let high = 1;
  let best: Rgb = fallback;
  for (let i = 0; i < 12; i++) {
    const t = (low + high) / 2;
    const candidate: Rgb = [
      Math.round(fg[0] + (fallback[0] - fg[0]) * t),
      Math.round(fg[1] + (fallback[1] - fg[1]) * t),
      Math.round(fg[2] + (fallback[2] - fg[2]) * t),
    ];
    if (contrastRatio(candidate, bg) >= MIN_TEXT_CONTRAST) {
      best = candidate;
      high = t;
    } else {
      low = t;
    }
  }
  return best;
}

function dominantCoreColor(
  samples: readonly { r: number; g: number; b: number; dist: number }[],
): Rgb {
  if (!samples.length) return [0, 0, 0];
  // Discard anti-aliased edge halos (below 68% of peak distance) while keeping the full body
  // of real strokes so a minor bright divider/highlight cannot outweigh the majority text color.
  let peakDist = 0;
  for (const pixel of samples) {
    if (pixel.dist > peakDist) peakDist = pixel.dist;
  }
  const coreFloor = peakDist * 0.68;
  let core = samples.filter((pixel) => pixel.dist >= coreFloor);
  if (core.length < Math.min(6, samples.length)) {
    const sorted = [...samples].sort((a, b) => b.dist - a.dist);
    core = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.25)));
  }

  // Quantize into 16-step RGB buckets to find the dominant text hue (avoids blending mixed-color lines).
  const buckets = new Map<number, { count: number; rSum: number; gSum: number; bSum: number }>();
  for (const pixel of core) {
    const key = ((pixel.r >> 4) << 8) | ((pixel.g >> 4) << 4) | (pixel.b >> 4);
    const entry = buckets.get(key);
    if (entry) {
      entry.count += 1;
      entry.rSum += pixel.r;
      entry.gSum += pixel.g;
      entry.bSum += pixel.b;
    } else {
      buckets.set(key, { count: 1, rSum: pixel.r, gSum: pixel.g, bSum: pixel.b });
    }
  }
  let bestBucket = { count: 0, rSum: 0, gSum: 0, bSum: 0 };
  for (const entry of buckets.values()) {
    if (entry.count > bestBucket.count) bestBucket = entry;
  }
  const seed: Rgb = [
    Math.round(bestBucket.rSum / bestBucket.count),
    Math.round(bestBucket.gSum / bestBucket.count),
    Math.round(bestBucket.bSum / bestBucket.count),
  ];

  // Refine with median of core pixels belonging to the dominant color cluster.
  const cluster: [number[], number[], number[]] = [[], [], []];
  for (const pixel of core) {
    if (Math.hypot(pixel.r - seed[0], pixel.g - seed[1], pixel.b - seed[2]) <= 32) {
      cluster[0].push(pixel.r);
      cluster[1].push(pixel.g);
      cluster[2].push(pixel.b);
    }
  }
  return cluster[0].length ? medianRgb(cluster) : seed;
}

/**
 * Uses horizontal ink projection to strip a bottom underline separated by a clean gap
 * so underlined links do not inflate estimated font height.
 */
function stripUnderlineFromBottom(
  rowInkCounts: readonly number[],
  y0: number,
  minY: number,
  maxY: number,
  inkWidth: number,
  stride: number,
): number {
  const height = maxY - minY + stride;
  if (height < 8 || inkWidth < 12) return maxY;
  const minGlyphRows = Math.max(5, Math.floor(height * 0.5));
  const rowWidthSamples = Math.max(1, inkWidth / stride);
  const denseLineThreshold = rowWidthSamples * 0.62;
  const gapThreshold = rowWidthSamples * 0.14;

  // Scan bottom 1–3 rows for a continuous underline band.
  let bandTop = maxY;
  let bandRows = 0;
  for (let y = maxY; y >= maxY - 2 * stride && y > minY + minGlyphRows; y -= stride) {
    const idx = Math.floor((y - y0) / stride);
    if ((rowInkCounts[idx] ?? 0) >= denseLineThreshold) {
      bandTop = y;
      bandRows += 1;
    } else {
      break;
    }
  }
  if (bandRows === 0) return maxY;

  // Require a clear low-ink gap row immediately above the underline band.
  let gapRows = 0;
  let glyphBottom = bandTop - stride;
  for (let y = bandTop - stride; y >= bandTop - 3 * stride && y > minY + 3; y -= stride) {
    const idx = Math.floor((y - y0) / stride);
    if ((rowInkCounts[idx] ?? 0) <= gapThreshold) {
      gapRows += 1;
      glyphBottom = y - stride;
    } else {
      break;
    }
  }
  if (gapRows === 0 || glyphBottom - minY + stride < minGlyphRows) return maxY;
  return glyphBottom;
}

export interface SampledTranslationStyle {
  background: string;
  bgRgb: Rgb;
  gradient: { top: string; bottom: string } | null;
  color: string;
  textRgb: Rgb;
  fontWeight: number;
  inkRect: TranslationRect | null;
  complexBackground?: boolean;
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
  return channels.map((values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]) as [
    number,
    number,
    number,
  ];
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

  const meanDist = (channels: [number[], number[], number[]], ref: Rgb) => {
    const count = channels[0].length;
    if (count === 0) return 0;
    let sum = 0;
    for (let i = 0; i < count; i++) {
      sum += Math.hypot(
        channels[0][i] - ref[0],
        channels[1][i] - ref[1],
        channels[2][i] - ref[2],
      );
    }
    return sum / count;
  };
  const topDispersion = meanDist(top, topRgb);
  const bottomDispersion = meanDist(bottom, bottomRgb);
  const allDispersion = meanDist(all, bgRgb);
  // Require visual noise on BOTH top and bottom edges so a clean UI button border
  // or a single 1px divider never triggers the photo/video translucent backdrop.
  const complexBackground =
    topDispersion >= 24 && bottomDispersion >= 24 && allDispersion >= 28;
  return { bgRgb, gradient: complexBackground ? null : gradient, complexBackground };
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
  interiorColor?: Rgb,
): SampledTranslationStyle {
  const { bgRgb: bg, gradient, complexBackground } = interiorColor
    ? { bgRgb: interiorColor, gradient: null, complexBackground: false }
    : sampleEdgeBandRgb(image, rect);
  const bgLuminance = bg[0] * 0.2126 + bg[1] * 0.7152 + bg[2] * 0.0722;
  const lightBackdrop = complexBackground ? bgLuminance > 155 : bgLuminance > 140;
  const fallbackRgb: Rgb = lightBackdrop ? [23, 23, 23] : [255, 255, 255];
  const fallbackColor = lightBackdrop ? "#171717" : "#ffffff";
  const background = complexBackground
    ? lightBackdrop
      ? "rgba(255, 255, 255, 0.86)"
      : "rgba(18, 22, 28, 0.82)"
    : `rgb(${bg.join(", ")})`;
  const fallbackStyle: SampledTranslationStyle = {
    background,
    bgRgb: bg,
    gradient,
    color: fallbackColor,
    textRgb: fallbackRgb,
    fontWeight: 400,
    inkRect: null,
    complexBackground,
  };

  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(image.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(image.height, Math.ceil(rect.y + rect.height));
  const spanW = x1 - x0;
  const spanH = y1 - y0;
  if (spanW < 2 || spanH < 2) {
    return fallbackStyle;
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
    return fallbackStyle;
  }

  const inkThreshold = Math.max(28, maxDist * 0.38);
  let minX = x1;
  let maxX = x0;
  let minY = y1;
  let maxY = y0;
  let inkSamples = 0;
  const rowCount = Math.ceil(spanH / stride);
  const rowInkCounts = new Array<number>(rowCount).fill(0);
  const inkPixels: Array<{ r: number; g: number; b: number; dist: number; y: number }> = [];

  for (let y = y0; y < y1; y += stride) {
    const rowIdx = Math.floor((y - y0) / stride);
    for (let x = x0; x < x1; x += stride) {
      const offset = (y * image.width + x) * 4;
      const r = image.data[offset];
      const g = image.data[offset + 1];
      const b = image.data[offset + 2];
      const dist = Math.hypot(r - bg[0], g - bg[1], b - bg[2]);
      if (dist >= inkThreshold) {
        inkSamples += 1;
        rowInkCounts[rowIdx] += 1;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        inkPixels.push({ r, g, b, dist, y });
      }
    }
  }

  const inkWidth = maxX - minX + stride;
  const strippedMaxY =
    inkSamples > 0
      ? stripUnderlineFromBottom(rowInkCounts, y0, minY, maxY, inkWidth, stride)
      : maxY;
  const inkHeight = strippedMaxY - minY + stride;
  const inkRect =
    inkSamples > 0 && inkWidth >= 2 && inkHeight >= 2
      ? {
          x: minX,
          y: minY,
          width: Math.min(rect.width, inkWidth),
          height: Math.min(rect.height, inkHeight),
        }
      : null;

  const glyphInkPixels =
    strippedMaxY < maxY ? inkPixels.filter((pixel) => pixel.y <= strippedMaxY) : inkPixels;
  const colorInkPixels = glyphInkPixels.length > 0 ? glyphInkPixels : inkPixels;

  let textRgb = fallbackRgb;
  if (!complexBackground && colorInkPixels.length > 0) {
    const core = neutralizeClearTypeFringe(dominantCoreColor(colorInkPixels));
    textRgb = ensureReadableContrast(core, bg, fallbackRgb);
  }

  const inkArea = inkRect ? (inkRect.width * inkRect.height) / (stride * stride) : 0;
  const fillRatio = inkArea > 0 ? colorInkPixels.length / inkArea : 0;
  const fontWeight = fillRatio >= 0.42 && (inkRect?.height ?? 0) >= 10 ? 600 : 400;

  const color = textRgb === fallbackRgb ? fallbackColor : `rgb(${textRgb.join(", ")})`;
  return { background, bgRgb: bg, gradient, color, textRgb, fontWeight, inkRect, complexBackground };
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
    translucentBackdrop?: boolean;
    lightBackdrop?: boolean;
  },
) {
  context.save();
  if (mask.translucentBackdrop) {
    const padX = 2;
    const padY = 1;
    const x = Math.max(0, mask.x - padX);
    const y = Math.max(0, mask.y - padY);
    const w = mask.width + padX * 2;
    const h = mask.height + padY * 2;
    const radius = Math.min(5, h * 0.28, w * 0.25);
    context.beginPath();
    if (typeof context.roundRect === "function") {
      context.roundRect(x, y, w, h, radius);
    } else {
      context.rect(x, y, w, h);
    }
    context.fillStyle = mask.background;
    if (typeof context.fill === "function") context.fill();
    else context.fillRect(x, y, w, h);
    if (typeof context.stroke === "function") {
      context.lineWidth = 1;
      context.strokeStyle = mask.lightBackdrop
        ? "rgba(15, 23, 42, 0.12)"
        : "rgba(255, 255, 255, 0.14)";
      context.stroke();
    }
    context.restore();
    return;
  }
  // Soft 1–2.5px feathered halo blends the erased patch seamlessly into surrounding UI edges.
  const feather = Math.min(2.5, Math.max(1, Math.min(mask.width, mask.height) * 0.16));
  context.shadowColor = mask.background;
  context.shadowBlur = feather;
  context.shadowOffsetX = 0;
  context.shadowOffsetY = 0;
  if (mask.gradient && typeof context.createLinearGradient === "function") {
    const gradient = context.createLinearGradient(mask.x, mask.y, mask.x, mask.y + mask.height);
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

interface TranslationLayoutEntry {
  sourceSize?: number;
  language: TranslationLanguage;
  shortLabel: boolean;
  buttonInk?: TranslationRect | null;
  samples: FontSample[];
  index: number;
  item: TranslationParagraph;
  text: string;
  displayOriginal: string;
  rect: TranslationRect;
  style: SampledTranslationStyle;
  lineHeight: number;
  isParagraph: boolean;
  layout: (targetFontSize?: number, typography?: TranslationTypography) => TranslationTextLayout;
}

type TranslationTypography = Pick<SampledTranslationStyle, "color" | "fontWeight">;

function median(values: number[]) {
  values.sort((a, b) => a - b);
  return (values[Math.floor((values.length - 1) / 2)] + values[Math.floor(values.length / 2)]) / 2;
}

function similarRgb(a: Rgb, b: Rgb, tolerance: number) {
  return a.every((value, channel) => Math.abs(value - b[channel]) <= tolerance);
}

// A tightly cropped OCR label can sit wholly inside a filled badge.
// Confirm the same surrounding surface above, below and on both sides.
function hasButtonSurround(image: ImageData, rect: TranslationRect, fill: Rgb) {
  const pad = Math.ceil(rect.height * 1.5);
  const left = Math.floor(rect.x) - pad, right = Math.ceil(rect.x + rect.width) + pad;
  const top = Math.floor(rect.y) - pad, bottom = Math.ceil(rect.y + rect.height) + pad;
  if (left < 0 || right >= image.width || top < 0 || bottom >= image.height) return false;
  const cx = Math.floor(rect.x + rect.width / 2), cy = Math.floor(rect.y + rect.height / 2);
  const colors = [[cx, top], [cx, bottom], [left, cy], [right, cy]].map(([x, y]): Rgb => {
    const p = (y * image.width + x) * 4;
    return [image.data[p], image.data[p + 1], image.data[p + 2]];
  });
  return !similarRgb(colors[0], fill, 30) && colors.every(rgb => similarRgb(rgb, colors[0], 16));
}

// An OCR box may enclose the control. Look for two clean bands of padding
// between its rim and its label before sampling the interior independently.
function buttonInterior(image: ImageData, rect: TranslationRect) {
  if (rect.width < 18 || rect.height < 12 || rect.width < rect.height) return;
  const dx = Math.max(3, Math.round(rect.width * 0.09));
  const dy = Math.max(3, Math.round(rect.height * 0.16));
  const inner = {
    x: rect.x + dx,
    y: rect.y + dy,
    width: rect.width - 2 * dx,
    height: rect.height - 2 * dy,
  };
  const pixel = (x: number, y: number): Rgb => {
    const offset = (Math.floor(y) * image.width + Math.floor(x)) * 4;
    return [image.data[offset], image.data[offset + 1], image.data[offset + 2]];
  };
  const fill = pixel(inner.x, inner.y);
  let rim = 0;
  for (let i = 0; i < 9; i++) {
    const x = inner.x + ((inner.width - 1) * i) / 8;
    if (
      !similarRgb(fill, pixel(x, inner.y), 10) ||
      !similarRgb(fill, pixel(x, inner.y + inner.height - 1), 10)
    )
      return;
    if (
      !similarRgb(fill, pixel(x, rect.y), 24) &&
      !similarRgb(fill, pixel(x, rect.y + rect.height - 1), 24)
    )
      rim++;
  }
  if (rim < 7 && similarRgb(fill, sampleEdgeBandRgb(image, rect).bgRgb, 24)) return;
  const style = sampleTranslationStyle(image, inner, fill);
  const ink = style.inkRect;
  if (
    ink &&
    ink.x > inner.x &&
    ink.x + ink.width < inner.x + inner.width &&
    ink.y > inner.y &&
    ink.y + ink.height < inner.y + inner.height
  )
    return style;
}

function groupTextColors(group: readonly TranslationLayoutEntry[]) {
  const palettes: TranslationLayoutEntry[][] = [];
  const typography = new Map<TranslationLayoutEntry, TranslationTypography>();
  for (const entry of group) {
    const palette = palettes.find((members) =>
      members.every(
        ({ style }) =>
          similarRgb(style.textRgb, entry.style.textRgb, 32) &&
          similarRgb(style.bgRgb, entry.style.bgRgb, 40),
      ),
    );
    if (palette) palette.push(entry);
    else palettes.push([entry]);
  }
  for (const palette of palettes) {
    if (palette.length < 2) continue;
    const color = medianRgb([
      palette.map(({ style }) => style.textRgb[0]),
      palette.map(({ style }) => style.textRgb[1]),
      palette.map(({ style }) => style.textRgb[2]),
    ]);
    const fitsEveryBackground = palette.every(
      ({ style }) => contrastRatio(color, style.bgRgb) >= MIN_TEXT_CONTRAST,
    );
    const bold = palette.filter(({ style }) => style.fontWeight === 600).length;
    for (const entry of palette) {
      typography.set(entry, {
        color: fitsEveryBackground ? `rgb(${color.join(", ")})` : entry.style.color,
        fontWeight: bold > palette.length / 2 ? 600 : 400,
      });
    }
  }
  return typography;
}

function harmonizeGlobalFontTiers(
  entries: readonly TranslationLayoutEntry[],
  layouts: TranslationTextLayout[],
  typography: ReadonlyMap<TranslationLayoutEntry, TranslationTypography>,
  minReadableFontSize: number,
) {
  const eligible = entries
    .map((entry) => ({ entry, layout: layouts[entry.index] }))
    .filter(
      (item): item is { entry: TranslationLayoutEntry; layout: TranslationTextLayout } =>
        Boolean(item.layout && !item.layout.pill && item.layout.fontSize >= minReadableFontSize),
    )
    .sort((a, b) => a.layout.fontSize - b.layout.fontSize);

  if (eligible.length < 2) return;

  const clusters: Array<typeof eligible> = [];
  for (const item of eligible) {
    const current = clusters[clusters.length - 1];
    if (current && item.layout.fontSize <= current[0].layout.fontSize * 1.14) {
      current.push(item);
    } else {
      clusters.push([item]);
    }
  }

  for (const cluster of clusters) {
    if (cluster.length < 2) continue;
    const minSize = cluster[0].layout.fontSize;
    const maxSize = cluster[cluster.length - 1].layout.fontSize;
    if (maxSize - minSize <= 0.35) continue;
    const rawMedian = median(cluster.map((item) => item.layout.fontSize));
    const tierSize = Math.max(minReadableFontSize, Math.round(rawMedian * 2) / 2);
    for (const { entry, layout } of cluster) {
      if (Math.abs(layout.fontSize - tierSize) <= 0.25) continue;
      const refit = entry.layout(tierSize, typography.get(entry));
      if (!refit.pill) {
        layouts[entry.index] = refit;
      }
    }
  }
}

function buildGroupedLayouts(
  entries: readonly TranslationLayoutEntry[],
  minReadableFontSize: number,
  calibrate: ReturnType<typeof createFontCalibration>,
) {
  const layouts: TranslationTextLayout[] = [];
  const typography = new Map<TranslationLayoutEntry, TranslationTypography>();
  for (const group of groupTranslationText(entries)) {
    for (const [entry, style] of groupTextColors(group)) typography.set(entry, style);
  }
  const rowSizes = new Map<TranslationLayoutEntry, number>();
  const matchedRows: TranslationLayoutEntry[][] = [];
  // Use the same target for neighboring prose, irrespective of how many OCR
  // lines each paragraph occupies. Fitting a long translation stays local.
  const prose = entries.flatMap(entry => {
    const fallback = entry.sourceSize;
    if (fallback === undefined || entry.shortLabel) return [];
    const match = calibrate?.(entry.samples, fallback, entry.style.fontWeight, false, entry.language);
    const body = entry.isParagraph || entry.rect.width > entry.lineHeight * 10;
    return [{ entry, rect: entry.rect, lineHeight: match?.size ?? fallback, isParagraph: body, match }];
  });
  for (const group of groupTranslationText(prose, (a, b) => {
    const h = Math.min(a.lineHeight, b.lineHeight);
    const gap = Math.max(a.rect.y, b.rect.y) - Math.min(a.rect.y + a.rect.height, b.rect.y + b.rect.height);
    return gap >= -h * 0.15 && gap <= h * 2.4 && Math.abs(a.rect.x - b.rect.x) <= h * 0.85 &&
      similarRgb(a.entry.style.bgRgb, b.entry.style.bgRgb, 40);
  }, 1 / 1.15)) {
    const reliable = group.filter(e => e.match);
    const target = median((reliable.length ? reliable : group).map(e => e.lineHeight));
    for (const { entry } of group) layouts[entry.index] = entry.layout(target, typography.get(entry));
  }
  const remaining = entries.filter(e => !layouts[e.index]);
  if (calibrate) {
    const candidates = remaining.filter((entry) => !entry.isParagraph && entry.samples.length && !entry.buttonInk);
    for (const row of groupTranslationText(
      candidates,
      (a, b) => areTranslationRowNeighbors(a, b, 6),
      0.65,
    )) {
      if (row.length < 2) continue;
      const estimate = median(
        row.map((e) =>
          estimateTranslationFontSize(e.item.text, e.lineHeight, e.style.inkRect?.height),
        ),
      );
      const match = calibrate(
        row.flatMap((e) => e.samples),
        estimate,
        median(row.map((e) => e.style.fontWeight)),
        true, row[0].language,
      );
      if (!match) continue;
      const members = row.filter((e) => match.matches(e.samples[0]));
      if (members.length < 2) continue;
      matchedRows.push(members);
      for (const e of members) rowSizes.set(e, match.size);
    }
  }
  for (const group of [
    ...matchedRows,
    ...remaining.filter(e => e.buttonInk).map(e => [e]),
    ...groupTranslationText(remaining.filter((e) => !rowSizes.has(e) && !e.buttonInk)),
  ]) {
    if (group.length === 1) {
      const [entry] = group;
      const estimate = estimateTranslationFontSize(
        entry.item.text,
        entry.lineHeight,
        entry.style.inkRect?.height,
      );
      const size = calibrate?.(entry.samples, estimate, entry.style.fontWeight, true, entry.language)?.size;
      layouts[entry.index] = entry.layout(
        size === undefined
          ? undefined
          : estimate < minReadableFontSize
            ? Math.min(estimate, size)
            : size,
        typography.get(entry),
      );
      continue;
    }
    const sourceSizes = group.map(({ item, lineHeight, style }) =>
      estimateTranslationFontSize(item.text, lineHeight, style.inkRect?.height),
    );
    const regularSizes = sourceSizes.filter((size) => size >= minReadableFontSize);
    const estimate = median(regularSizes.length ? regularSizes : [...sourceSizes]);
    // Ink can reveal captions or badges even when OCR padded their boxes to match the row.
    const smallTextCutoff = Math.max(minReadableFontSize, estimate * 0.72);
    const regular = group.filter((_, i) => sourceSizes[i] >= smallTextCutoff);
    const targetSize =
      rowSizes.get(group[0]) ??
      calibrate?.(
        regular.flatMap((entry) => entry.samples),
        estimate,
        median(regular.map((entry) => typography.get(entry)?.fontWeight ?? entry.style.fontWeight)),
      )?.size ??
      estimate;
    const initial = group.map((entry, index) =>
      entry.layout(
        sourceSizes[index] < smallTextCutoff
          ? Math.min(
              sourceSizes[index],
              calibrate?.(entry.samples, sourceSizes[index], entry.style.fontWeight)?.size ??
                sourceSizes[index],
            )
          : targetSize,
        typography.get(entry),
      ),
    );
    // Very tight boxes keep their individual fit without shrinking their neighbors.
    const commonSize = Math.min(
      targetSize,
      ...initial
        .filter(
          (layout, index) =>
            sourceSizes[index] >= smallTextCutoff &&
            !layout.pill &&
            layout.fontSize >= targetSize * 0.65,
        )
        .map(({ fontSize }) => fontSize),
    );
    group.forEach((entry, index) => {
      const layout = initial[index];
      layouts[entry.index] =
        sourceSizes[index] >= smallTextCutoff && !layout.pill && layout.fontSize > commonSize
          ? entry.layout(commonSize, typography.get(entry))
          : layout;
    });

    const singleLines = group.filter(({ index }, groupIndex) => {
      const layout = layouts[index];
      return (
        sourceSizes[groupIndex] >= smallTextCutoff &&
        !layout.pill &&
        layout.lines.length === 1 &&
        Math.abs(layout.fontSize - commonSize) < commonSize * 0.01
      );
    });
    for (const row of groupTranslationText(singleLines, areTranslationRowNeighbors)) {
      if (row.length < 2) continue;
      const rowLayouts = row.map(({ index }) => layouts[index]);
      const baseline = median(rowLayouts.map((layout) => layout.y + layout.baseline));
      for (const layout of rowLayouts) layout.y = baseline - layout.baseline;
    }
  }
  harmonizeGlobalFontTiers(entries, layouts, typography, minReadableFontSize);
  return layouts;
}

export function buildTranslationAppearance(
  base: HTMLCanvasElement,
  original: OcrResult,
  translated: TranslationBlock[],
  paragraphs?: readonly TranslationParagraph[],
  scale = 1,
  calibrateChinese = false,
  sourceLanguage: TranslationLanguage = "auto",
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
  const prepared: TranslationLayoutEntry[] = [];

  items.forEach((item, index) => {
    const translatedBlock = translations.get(item.id);
    const rawText = translatedBlock?.text;
    if (!rawText?.trim()) throw new Error("译文文字块不完整，请重试");
    const text = stripEmojiAndUiIcons(rawText) || rawText.trim();
    const displayOriginal = translatedBlock?.fixedSource?.trim() || item.text;
    // Zero-mask passthrough when translation is effectively unchanged from original
    // (e.g. repo names, language badges, identifiers) to preserve crisp native pixels.
    if (isTranslationUnchanged(displayOriginal, text)) {
      return;
    }
    const rect = allRects[index];
    const sampleRect = clampRect(item.memberRects[0] ?? rect, base.width, base.height);
    const chinese = calibrateChinese && /\p{Script=Han}/u.test(text);
    let button =
      chinese && !item.isMultiLine ? buttonInterior(pixels, sampleRect) : undefined;
    const style = button ?? sampleTranslationStyle(pixels, sampleRect);
    let language = sourceLanguage;
    if (language === "auto") {
      if (/\p{Script=Hangul}/u.test(item.text)) language = "ko";
      else if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(item.text)) language = "ja";
    }
    const menuLike = (p: TranslationParagraph) => !p.isMultiLine && p.text.length <= 20 &&
      p.text.trim().split(/\s+/).length <= 2;
    if (!button && chinese && menuLike(item) && style.inkRect && hasButtonSurround(pixels, rect, style.bgRgb)) button = style;
    const shortLabel = !!button || (chinese && menuLike(item) && items.some((other, i) =>
      i !== index && menuLike(other) && areTranslationRowNeighbors(
        { rect, lineHeight: item.lineHeight, isParagraph: false },
        { rect: allRects[i], lineHeight: other.lineHeight, isParagraph: false }, 6)));
    const indices = [...new Set([0, Math.floor(item.memberIds.length / 2), item.memberIds.length - 1])];
    const samples: FontSample[] = [];
    const estimates: number[] = [];
    for (const i of chinese ? indices : []) {
      const line = original.blocks[item.memberIds[i]];
      if (!line) continue;
      const sampleText = (item.isMultiLine ? line.text : item.text).trim();
      const bounds = clampRect(item.memberRects[i], base.width, base.height);
      const sampled = i === 0 ? style : sampleTranslationStyle(pixels, bounds);
      const sample: FontSample = { text: sampleText, rect: button?.inkRect ?? bounds, background: sampled.bgRgb };
      sample.ink = sourceMask(pixels, sample);
      if (line.confidence >= 0.75) samples.push(sample);
      const ink = sample.ink ?? sampled.inkRect;
      if (!ink) continue;
      const family = sourceFontFamilies(sampleText, language)[0];
      context.font = `${sampled.fontWeight} 100px "${family}"`;
      const m = context.measureText(sampleText);
      const glyphHeight = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
      const glyphWidth = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
      const fromHeight = ink.height * 100 / glyphHeight;
      const fromWidth = ink.width * 100 / glyphWidth;
      // Long lines give a second estimate even when a code chip or icon
      // contaminates the vertical extent of the observed ink.
      const size = sampleText.length >= 8 && fromWidth > 0 && Number.isFinite(fromWidth)
        ? median([fromHeight, fromWidth, bounds.height * 0.95]) : fromHeight;
      const opticalScale = /\p{Script=Han}/u.test(sampleText) ? 1 : LATIN_TO_CJK_OPTICAL_SCALE;
      if (Number.isFinite(size) && size > 0) {
        estimates.push(Math.min(bounds.height * 1.25, size * opticalScale));
      }
    }
    const neighbors = allRects.filter((_, otherIndex) => otherIndex !== index);
    const extraRightWidth =
      item.isMultiLine || button ? 0 : probeRightWhitespace(pixels, rect, neighbors, style.bgRgb);
    const bgLuminance = style.bgRgb[0] * 0.2126 + style.bgRgb[1] * 0.7152 + style.bgRgb[2] * 0.0722;
    const pillStyle = {
      background: `rgba(${style.bgRgb.join(", ")}, 0.94)`,
      border: bgLuminance > 140 ? "rgba(15, 23, 42, 0.18)" : "rgba(255, 255, 255, 0.24)",
    };

    const layout: TranslationLayoutEntry["layout"] = (targetFontSize, typography = style) => {
      const { color, fontWeight: weight } = typography;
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
      // Apply the same visible-height ceiling to grouped sizes and to the
      // heuristic fallback used for short labels that cannot be matched.
      let cappedSize = targetFontSize;
      const sourceText = item.isMultiLine
        ? (original.blocks[item.memberIds[0]]?.text ?? item.text)
        : item.text;
      if (shortLabel && style.inkRect) {
        const family = sourceFontFamilies(sourceText, language)[0];
        context.font = `${weight} 100px "${family}", sans-serif`;
        const sourceMetrics = context.measureText(sourceText);
        const fullHeight =
          sourceMetrics.actualBoundingBoxAscent + sourceMetrics.actualBoundingBoxDescent;
        const body = labelBodyHeight(
          family === "Segoe UI" ? sourceText : "",
          context.measureText("x").actualBoundingBoxAscent,
          context.measureText("H").actualBoundingBoxAscent,
          fullHeight,
        );
        const chinese = metrics("国", 100);
        const chineseHeight = chinese.ascent + chinese.descent;
        if (body > 0 && fullHeight > 0 && chineseHeight > 0) {
          const ceiling =
            (style.inkRect.height * Math.min(1, body / fullHeight) * 100) / chineseHeight;
          cappedSize = Math.min(
            targetFontSize ??
              estimateTranslationFontSize(item.text, item.lineHeight, style.inkRect.height),
            ceiling,
          );
        }
      }
      return {
        ...layoutTranslationText(item.text, text, rect, measure, metrics, {
          inkRect: style.inkRect,
          fontWeight: weight,
          sourceLineHeight: item.lineHeight,
          extraRightWidth,
          isParagraph: item.isMultiLine,
          targetFontSize: cappedSize,
          minReadableFontSize,
          canvasBounds,
          pillStyle,
        }),
        color,
      };
    };

    prepared.push({
      samples, shortLabel, language,
      sourceSize: chinese ? (estimates.length ? median(estimates) : item.lineHeight * 0.8) : undefined,
      index: prepared.length,
      buttonInk: button?.inkRect,
      item,
      text,
      displayOriginal,
      rect,
      style,
      lineHeight: item.lineHeight,
      isParagraph: item.isMultiLine,
      layout,
    });
  });

  const layouts = buildGroupedLayouts(
    prepared,
    minReadableFontSize,
    calibrateChinese ? createFontCalibration(pixels, TRANSLATION_FONT, scale) : undefined,
  );
  const blocks: OcrResult["blocks"] = [];
  const pairs: TranslationPair[] = [];
  const masks: Array<{
    x: number;
    y: number;
    width: number;
    height: number;
    background: string;
    gradient: { top: string; bottom: string } | null;
    translucentBackdrop?: boolean;
    lightBackdrop?: boolean;
  }> = [];

  prepared.forEach(({ item, text, displayOriginal, rect, style, buttonInk }, index) => {
    const layout = layouts[index];
    // Mask every original member line tightly (so neighboring icons outside a short last line stay intact).
    for (const rawMember of item.memberRects) {
      const member = clampRect(rawMember, base.width, base.height);
      const memberStyle =
        item.memberRects.length === 1 ? style : sampleTranslationStyle(pixels, member);
      const memberBgLum =
        memberStyle.bgRgb[0] * 0.2126 +
        memberStyle.bgRgb[1] * 0.7152 +
        memberStyle.bgRgb[2] * 0.0722;
      masks.push({
        ...(buttonInk ?? member),
        background: memberStyle.background,
        gradient: memberStyle.gradient,
        translucentBackdrop: Boolean(memberStyle.complexBackground),
        lightBackdrop: memberBgLum > 155,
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
