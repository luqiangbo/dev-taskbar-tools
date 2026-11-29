export interface TranslationTextLayout {
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontWeight?: number;
  lineHeight: number;
  /** Alphabetic baseline measured from the first line box's top. */
  baseline: number;
  /** Shift the DOM line box so its baseline matches the painted glyphs. */
  selectionOffsetY: number;
  lines: string[];
  color: string;
  /** Subtle rounded pill backdrop used only when a narrow UI label cannot fit at readable size. */
  pill?: {
    x: number;
    y: number;
    width: number;
    height: number;
    background: string;
    border: string;
  };
}

export interface TranslationLayoutOptions {
  inkRect?: { x: number; y: number; width: number; height: number } | null;
  fontWeight?: number;
  sourceLineHeight?: number;
  extraRightWidth?: number;
  isParagraph?: boolean;
  /** Optional ceiling used by menu-group harmonization to align sibling font sizes. */
  maxFontSizeOverride?: number;
  /** Minimum readable font size before activating a compact rounded pill backdrop. */
  minReadableFontSize?: number;
  canvasBounds?: { width: number; height: number };
  pillStyle?: { background: string; border: string };
}

type Measure = (text: string, size: number) => number;
type Metrics = (
  text: string,
  size: number,
) => {
  ascent: number;
  descent: number;
  fontAscent: number;
  fontDescent: number;
};

// WebView2 provides Unicode grapheme segmentation; keep local typing compatible
// with the project's ES2020 library instead of changing its compiler target.
const segmenter = new (
  Intl as unknown as {
    Segmenter: new (
      locale: string,
      options: { granularity: "grapheme" },
    ) => {
      segment: (text: string) => Iterable<{ segment: string }>;
    };
  }
).Segmenter("und", { granularity: "grapheme" });
const graphemes = (text: string) => Array.from(segmenter.segment(text), (item) => item.segment);
const latin = /^[\p{Script=Latin}\p{N}\p{M}'’\-]+$/u;
const opening = /^[（([{「『【《〈“‘]$/u;
const closing = /^[，。！？；：、）)\]}」』】》〉”’.,!?;:]$/u;

function unitsForLine(text: string, width: number, size: number, measure: Measure) {
  const tokens: string[] = [];
  let word = "";
  const flush = () => {
    if (!word) return;
    tokens.push(...(measure(word, size) > width ? graphemes(word) : [word]));
    word = "";
  };
  for (const character of graphemes(text)) {
    if (latin.test(character)) word += character;
    else {
      flush();
      tokens.push(character);
    }
  }
  flush();
  const units: string[] = [];
  let prefix = "";
  for (const token of tokens) {
    if (opening.test(token) || (prefix && /^\s+$/u.test(token))) prefix += token;
    else if (closing.test(token) && units.length && !prefix) {
      // Bind closing punctuation to the preceding non-whitespace unit.
      let trailing = "";
      while (units.length > 1 && /^\s+$/u.test(units[units.length - 1]))
        trailing = units.pop()! + trailing;
      units[units.length - 1] += trailing + token;
    } else {
      units.push(prefix + token);
      prefix = "";
    }
  }
  if (prefix) {
    if (units.length) units[units.length - 1] += prefix;
    else units.push(prefix);
  }
  return units;
}

export function wrapTranslationText(text: string, width: number, size: number, measure: Measure) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r\n|[\r\n]/)) {
    if (measure(paragraph, size) <= width) {
      lines.push(paragraph);
      continue;
    }
    let line = "";
    for (const unit of unitsForLine(paragraph, width, size, measure)) {
      // Preserve copied whitespace without creating an otherwise empty line
      // when the separator after an English word reaches the right edge.
      if (/^\s+$/u.test(unit)) {
        line += unit;
        continue;
      }
      if (line && measure(line + unit, size) > width) {
        lines.push(line);
        line = "";
      }
      line += unit;
    }
    lines.push(line);
  }
  return lines;
}

export function fitTranslationText(
  text: string,
  width: number,
  height: number,
  measure: Measure,
  maxFontSize = height * 0.82,
) {
  if (![width, height, maxFontSize].every((value) => Number.isFinite(value) && value > 0))
    throw new Error("文字区域尺寸无效");
  const fits = (size: number, lines: string[]) =>
    lines.length * size * 1.25 <= height &&
    lines.every((line) => measure(line.trimEnd(), size) <= width);
  let high = Math.min(maxFontSize, height / 1.25);
  // Relative bounds keep high-DPI layout exactly proportional.
  let low = high / 2 ** 20;
  let lines = wrapTranslationText(text, width, low, measure);
  if (!fits(low, lines)) throw new Error("文字区域过小，无法完整显示译文，请缩小翻译范围");
  const preferred = wrapTranslationText(text, width, high, measure);
  if (fits(high, preferred)) return { fontSize: high, lineHeight: high * 1.25, lines: preferred };
  for (let iteration = 0; iteration < 20; iteration++) {
    const size = (low + high) / 2;
    const next = wrapTranslationText(text, width, size, measure);
    if (fits(size, next)) {
      low = size;
      lines = next;
    } else high = size;
  }
  return { fontSize: low, lineHeight: low * 1.25, lines };
}

const cjkScript = /\p{Script=Han}|\p{Script=Hiragana}|\p{Script=Katakana}|\p{Script=Hangul}/u;
const latinAscender = /[A-Z0-9bdfhklt]/;
const latinDescender = /[gjpqy]/;

function estimateFontSizeFromInk(
  original: string,
  inkHeight: number,
  rectHeight: number,
): number {
  let factor = 0.82;
  if (cjkScript.test(original)) {
    factor = 0.82;
  } else {
    const hasAscender = latinAscender.test(original);
    const hasDescender = latinDescender.test(original);
    if (hasAscender && hasDescender) factor = 0.92;
    else if (hasAscender) factor = 0.72;
    else if (hasDescender) factor = 0.72;
    else factor = 0.56;
  }
  const estimated = inkHeight / factor;
  const minSize = Math.min(rectHeight * 0.65, inkHeight);
  const maxSize = rectHeight * 0.96;
  return Math.max(minSize, Math.min(maxSize, estimated));
}

export function layoutTranslationText(
  original: string,
  translated: string,
  rect: { x: number; y: number; width: number; height: number },
  measure: Measure,
  metrics?: Metrics,
  options?: TranslationLayoutOptions,
): Omit<TranslationTextLayout, "color"> {
  const ink = options?.inkRect ?? null;
  const fontWeight = options?.fontWeight ?? 400;
  const isParagraph = options?.isParagraph ?? false;
  const extraRight = Math.max(0, options?.extraRightWidth ?? 0);
  const sourceHeight = options?.sourceLineHeight ?? rect.height;

  const source = isParagraph
    ? { fontSize: Math.max(8, sourceHeight * 0.82) }
    : fitTranslationText(original, rect.width, rect.height, measure);
  const padX = ink || isParagraph ? 0 : Math.min(source.fontSize * 0.12, rect.width * 0.05);
  const padY = ink || isParagraph ? 0 : Math.min(source.fontSize * 0.08, rect.height * 0.05);
  const horizontalLeft = ink && !isParagraph ? Math.max(rect.x, ink.x) : rect.x + padX;
  const baseWidth = Math.max(
    1,
    ink && !isParagraph ? rect.x + rect.width - horizontalLeft : rect.width - padX * 2,
  );
  const rawTargetMaxSize =
    ink && !isParagraph
      ? estimateFontSizeFromInk(original, ink.height, rect.height)
      : isParagraph && ink
        ? estimateFontSizeFromInk(original, Math.min(ink.height, sourceHeight), sourceHeight)
        : source.fontSize;
  const targetMaxSize =
    options?.maxFontSizeOverride !== undefined
      ? Math.min(rawTargetMaxSize, options.maxFontSizeOverride)
      : rawTargetMaxSize;

  let activeWidth = baseWidth;
  let usedPill = false;
  let fit: ReturnType<typeof fitTranslationText>;
  if (isParagraph) {
    // Keep paragraph font close to original line size and reflow naturally inside the merged box.
    fit = fitTranslationText(
      translated,
      activeWidth,
      Math.max(1, rect.height - padY * 2),
      measure,
      targetMaxSize,
    );
  } else {
    const singleLineBudget = Math.max(rect.height - padY * 2, targetMaxSize * 1.25);
    let singleTry = fitTranslationText(
      translated,
      baseWidth,
      singleLineBudget,
      measure,
      targetMaxSize,
    );
    // If a narrow UI/menu label had to shrink noticeably and clean whitespace exists to the right,
    // safely expand into that whitespace so translated text keeps the original menu font size.
    if (extraRight > 2 && singleTry.fontSize < targetMaxSize * 0.92) {
      const expandedWidth = baseWidth + extraRight;
      const expandedTry = fitTranslationText(
        translated,
        expandedWidth,
        singleLineBudget,
        measure,
        targetMaxSize,
      );
      if (expandedTry.lines.length === 1 && expandedTry.fontSize > singleTry.fontSize) {
        const needed = Math.ceil(measure(expandedTry.lines[0].trimEnd(), expandedTry.fontSize)) + 2;
        activeWidth = Math.max(baseWidth, Math.min(expandedWidth, needed));
        singleTry = expandedTry;
      }
    }
    fit =
      singleTry.lines.length === 1 && singleTry.fontSize <= rect.height
        ? singleTry
        : fitTranslationText(
            translated,
            activeWidth,
            Math.max(1, rect.height - padY * 2),
            measure,
            targetMaxSize,
          );

    // Min-size readability protection: when a tiny button/tab forces translated text to shrink
    // below a legible floor, expand into a compact rounded pill badge instead of ant-sized glyphs.
    const minReadable = options?.minReadableFontSize ?? 0;
    if (
      minReadable > 0 &&
      options?.pillStyle &&
      fit.fontSize < minReadable &&
      fit.fontSize < targetMaxSize * 0.92 &&
      rect.height >= minReadable * 1.15
    ) {
      const protectedSize = Math.min(Math.max(targetMaxSize, rect.height * 0.78), minReadable);
      const canvasW = options.canvasBounds?.width ?? rect.x + rect.width + protectedSize * 6;
      const neededWidth = Math.ceil(measure(translated, protectedSize)) + 2;
      const maxPillTextWidth = Math.max(
        activeWidth,
        Math.min(canvasW - 12, Math.max(rect.width * 2.5, rect.width + protectedSize * 6)),
      );
      const pillTextWidth = Math.max(activeWidth, Math.min(maxPillTextWidth, neededWidth));
      const pillFit = fitTranslationText(
        translated,
        pillTextWidth,
        Math.max(rect.height, protectedSize * 1.35),
        measure,
        protectedSize,
      );
      if (pillFit.fontSize > fit.fontSize * 1.06) {
        fit = pillFit;
        activeWidth = pillTextWidth;
        usedPill = true;
      }
    }
  }

  const height = fit.lines.length * fit.lineHeight;
  const values = fit.lines.filter(Boolean).map((line) => metrics?.(line, fit.fontSize));
  const ascent = Math.max(fit.fontSize * 0.8, ...values.map((value) => value?.ascent ?? 0));
  const descent = Math.max(fit.fontSize * 0.2, ...values.map((value) => value?.descent ?? 0));
  const font = metrics?.("国Ag", fit.fontSize);
  const fontAscent = font?.fontAscent ?? fit.fontSize * 0.8;
  const fontDescent = font?.fontDescent ?? fit.fontSize * 0.2;
  const naturalBaseline = (fit.lineHeight - fontAscent - fontDescent) / 2 + fontAscent;
  const baseline = Math.max(ascent, Math.min(fit.lineHeight - descent, naturalBaseline));

  let x = horizontalLeft;
  let width = activeWidth;
  if (!usedPill && ink && !isParagraph && fit.lines.length === 1 && activeWidth === baseWidth) {
    const leftMargin = ink.x - rect.x;
    const rightMargin = rect.x + rect.width - (ink.x + ink.width);
    const centeredInBox =
      leftMargin > rect.width * 0.12 &&
      rightMargin > rect.width * 0.12 &&
      Math.abs(leftMargin - rightMargin) <= Math.max(leftMargin, rightMargin) * 0.25;
    if (centeredInBox) {
      const lineWidth = measure(fit.lines[0].trimEnd(), fit.fontSize);
      const inkCenterX = ink.x + ink.width / 2;
      const centeredX = inkCenterX - lineWidth / 2;
      x = Math.max(rect.x, Math.min(rect.x + rect.width - lineWidth, centeredX));
      width = Math.max(1, rect.x + rect.width - x);
    }
  }

  let y: number;
  if (fit.lines.length === 1 && !isParagraph) {
    if (ink) {
      const inkCenterY = ink.y + ink.height / 2;
      const glyphCenterOffset = baseline - (ascent - descent) / 2;
      y = inkCenterY - glyphCenterOffset;
    } else {
      y = rect.y + (rect.height - height) / 2;
    }
  } else {
    y = rect.y + padY;
  }

  let pill: TranslationTextLayout["pill"];
  if (usedPill && options?.pillStyle) {
    const pillPadX = Math.max(3, Math.round(fit.fontSize * 0.35));
    const pillPadY = Math.max(2, Math.round(fit.fontSize * 0.18));
    const measuredLineW = Math.max(
      ...fit.lines.map((line) => measure(line.trimEnd(), fit.fontSize)),
      1,
    );
    const textBoxW = Math.min(activeWidth, Math.ceil(measuredLineW) + 2);
    const pillW = textBoxW + pillPadX * 2;
    const pillH = height + pillPadY * 2;
    const anchorCenterX = ink ? ink.x + ink.width / 2 : rect.x + rect.width / 2;
    const maxPillX = options.canvasBounds
      ? Math.max(2, options.canvasBounds.width - pillW - 2)
      : Number.POSITIVE_INFINITY;
    const maxPillY = options.canvasBounds
      ? Math.max(2, options.canvasBounds.height - pillH - 2)
      : Number.POSITIVE_INFINITY;
    const pillX = Math.max(2, Math.min(maxPillX, anchorCenterX - pillW / 2));
    const pillY = Math.max(2, Math.min(maxPillY, y - pillPadY));
    x = pillX + pillPadX;
    y = pillY + pillPadY;
    width = textBoxW;
    pill = {
      x: pillX,
      y: pillY,
      width: pillW,
      height: pillH,
      background: options.pillStyle.background,
      border: options.pillStyle.border,
    };
  }

  return {
    ...fit,
    fontWeight,
    x,
    y,
    width,
    height,
    baseline,
    selectionOffsetY: baseline - naturalBaseline,
    ...(pill ? { pill } : {}),
  };
}

export interface MenuHarmonizeEntry {
  rect: { x: number; y: number; width: number; height: number };
  isParagraph: boolean;
  layout: TranslationTextLayout;
  refit: (maxFontSize: number) => TranslationTextLayout;
}

function areMenuSiblings(a: MenuHarmonizeEntry, b: MenuHarmonizeEntry): boolean {
  const maxH = Math.max(a.rect.height, b.rect.height);
  const minH = Math.min(a.rect.height, b.rect.height);
  if (Math.abs(a.rect.height - b.rect.height) > maxH * 0.28) return false;

  const top = a.rect.y <= b.rect.y ? a : b;
  const bottom = top === a ? b : a;
  const gap = bottom.rect.y - (top.rect.y + top.rect.height);
  if (gap < -minH * 0.15 || gap > maxH * 2.4) return false;

  const aRight = a.rect.x + a.rect.width;
  const bRight = b.rect.x + b.rect.width;
  const horizontalOverlap = Math.min(aRight, bRight) - Math.max(a.rect.x, b.rect.x);
  if (horizontalOverlap <= 0) return false;

  const alignTol = Math.max(12, minH * 0.85);
  const leftAligned = Math.abs(a.rect.x - b.rect.x) <= alignTol;
  const rightAligned = Math.abs(aRight - bRight) <= alignTol;
  const centerAligned =
    Math.abs(a.rect.x + a.rect.width / 2 - (b.rect.x + b.rect.width / 2)) <= alignTol;
  return leftAligned || rightAligned || centerAligned;
}

/**
 * Unifies font sizes across vertically stacked, sibling-aligned single-line UI menu/list items
 * so translated menus share a crisp, consistent visual typography scale.
 */
export function harmonizeMenuLayouts(entries: readonly MenuHarmonizeEntry[]): TranslationTextLayout[] {
  const result = entries.map((entry) => entry.layout);
  const candidates = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => !entry.isParagraph && entry.layout.lines.length === 1 && !entry.layout.pill);
  if (candidates.length < 2) return result;

  const visited = new Set<number>();
  for (let i = 0; i < candidates.length; i++) {
    if (visited.has(i)) continue;
    const queue = [i];
    visited.add(i);
    const group: typeof candidates = [];
    while (queue.length > 0) {
      const currentIdx = queue.shift()!;
      const current = candidates[currentIdx];
      group.push(current);
      for (let j = 0; j < candidates.length; j++) {
        if (visited.has(j)) continue;
        if (areMenuSiblings(current.entry, candidates[j].entry)) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    if (group.length < 2) continue;

    const sizes = group.map((item) => item.entry.layout.fontSize).sort((a, b) => a - b);
    const mid = Math.floor(sizes.length / 2);
    const median = sizes.length % 2 === 1 ? sizes[mid] : (sizes[mid - 1] + sizes[mid]) / 2;
    const outlierFloor = group.length >= 3 ? median * 0.55 : 0;
    const normalSizes = sizes.filter((size) => size >= outlierFloor);
    const unified = normalSizes.length > 0 ? Math.min(...normalSizes) : sizes[0];
    if (sizes[sizes.length - 1] - unified <= 0.5) continue;

    for (const item of group) {
      if (item.entry.layout.fontSize > unified + 0.25) {
        result[item.index] = item.entry.refit(unified);
      }
    }
  }
  return result;
}
