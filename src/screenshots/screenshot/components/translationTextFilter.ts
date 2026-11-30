import type { OcrTextBlock } from "../../../api/screenshotTypes";
import type { ParagraphImagePixels, TranslationRect } from "./translationParagraphs";

const EMOJI_SEQUENCE =
  /(?:[\u{1F1E6}-\u{1F1FF}]{2}|[\p{Extended_Pictographic}](?:[\uFE0E\uFE0F]|\u20E3|[\u{1F3FB}-\u{1F3FF}]|\u200D[\p{Extended_Pictographic}])*)/gu;

const UI_ICON_CHARS =
  "☆★●○◉◎◦•▪▫■□◆◇▲△▼▽▶▷◀◁▸▹▾▿✓✔✕✖✗✘☑☐☒⚙⚠ℹ↗↘↙↖→←↑↓⇒⇐⌘⌥⌃⇧⏎⌫⎋⋮⋯☰⊕⊖⊗";

const LEADING_UI_ICON = new RegExp(`^(?:[${UI_ICON_CHARS}·|]+\\s*)+`, "u");
const TRAILING_UI_ICON = new RegExp(`(?:\\s*[${UI_ICON_CHARS}·|]+)+$`, "u");
const INLINE_UI_ICON = new RegExp(`\\s+[${UI_ICON_CHARS}]+\\s+`, "gu");
const INLINE_SPLIT_DELIMITER = /\s+[·•|☆★●○◉◆◇▸►▶]\s+/u;

const HAS_LETTER = /[\p{L}]/u;
const REPO_OR_PATH = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)+$/u;
const URL_OR_DOMAIN = /^(?:https?:\/\/\S+|www\.\S+|[a-z0-9-]+(?:\.[a-z0-9-]+)+\/\S*)$/iu;
const HANDLE_OR_ISSUE = /^(?:@[A-Za-z0-9._-]+|#[0-9]+)$/u;
const VERSION_OR_METRIC =
  /^[+-]?(?:v?\d+(?:[.,]\d+)*(?:[kKmMbB%]|[a-zA-Z]{1,3})?|\d{1,4}[-/:]\d{1,2}(?:[-/:]\d{1,4})?)$/u;
const TECH_ID = /^(?:[A-Z0-9]+[-_/.][A-Z0-9._-]+|[A-Za-z]+[-_][A-Za-z0-9._-]+)$/u;
const SHORTCUT_TOKEN =
  /^(?:(?:Ctrl|Alt|Shift|Cmd|Meta|Win|Super|Option|Fn)\+)+(?:[A-Za-z0-9]|F\d{1,2}|Esc|Tab|Enter|Space|Del|Backspace|Home|End|PgUp|PgDn|Up|Down|Left|Right)$/iu;

const PROGRAMMING_LANGUAGES = new Set([
  "Go",
  "Python",
  "Rust",
  "TypeScript",
  "JavaScript",
  "Java",
  "Kotlin",
  "Swift",
  "Ruby",
  "PHP",
  "Shell",
  "Bash",
  "PowerShell",
  "HTML",
  "CSS",
  "SCSS",
  "Sass",
  "Less",
  "SQL",
  "C",
  "C++",
  "C#",
  "Dart",
  "Zig",
  "Lua",
  "Perl",
  "Scala",
  "Elixir",
  "Erlang",
  "Haskell",
  "OCaml",
  "Clojure",
  "Vue",
  "Svelte",
  "Astro",
  "Dockerfile",
  "Makefile",
  "CMake",
  "JSON",
  "YAML",
  "TOML",
  "XML",
  "Markdown",
  "Objective-C",
  "Assembly",
  "MATLAB",
  "R",
  "Julia",
  "Solidity",
  "Nix",
  "TeX",
]);

type Rgb = [number, number, number];

interface InkRun {
  start: number;
  end: number;
  width: number;
  pixels: number;
  rgb: Rgb;
}

/**
 * Strips emojis (including inline emojis) and isolated UI icon substitute symbols
 * produced by OCR (e.g. `☆`, `●`, `📈`, `🔥`) so only clean natural language remains.
 */
export function stripEmojiAndUiIcons(text: string): string {
  return text
    .replace(EMOJI_SEQUENCE, " ")
    .replace(INLINE_UI_ICON, " ")
    .replace(LEADING_UI_ICON, "")
    .replace(TRAILING_UI_ICON, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function hasLeadingIconSymbol(text: string): boolean {
  const trimmed = text.trimStart();
  if (!trimmed) return false;
  if (LEADING_UI_ICON.test(trimmed)) return true;
  EMOJI_SEQUENCE.lastIndex = 0;
  const match = EMOJI_SEQUENCE.exec(trimmed);
  return match !== null && match.index === 0;
}

export function hasTrailingIconSymbol(text: string): boolean {
  const trimmed = text.trimEnd();
  if (!trimmed) return false;
  if (TRAILING_UI_ICON.test(trimmed)) return true;
  EMOJI_SEQUENCE.lastIndex = 0;
  let lastEnd = -1;
  let match: RegExpExecArray | null;
  while ((match = EMOJI_SEQUENCE.exec(trimmed)) !== null) {
    lastEnd = match.index + match[0].length;
  }
  return lastEnd === trimmed.length;
}

/**
 * Returns true when an OCR block contains no translatable natural language
 * (e.g. pure emoji/symbols, numeric counters `26.5k`, repo slugs `owner/repo`,
 * language+count metadata `● Go ☆ 26.5k`, shortcuts `Ctrl+N`, URLs, versions).
 */
export function shouldSkipTranslation(text: string): boolean {
  const cleaned = stripEmojiAndUiIcons(text);
  if (!cleaned || !HAS_LETTER.test(cleaned)) return true;
  if (
    REPO_OR_PATH.test(cleaned) ||
    URL_OR_DOMAIN.test(cleaned) ||
    HANDLE_OR_ISSUE.test(cleaned) ||
    VERSION_OR_METRIC.test(cleaned) ||
    SHORTCUT_TOKEN.test(cleaned)
  ) {
    return true;
  }
  if (!cleaned.includes(" ") && TECH_ID.test(cleaned) && /\d/.test(cleaned)) {
    return true;
  }
  const tokens = cleaned.split(/\s+/);
  if (tokens.length <= 4) {
    const allMeta = tokens.every(
      (token) =>
        PROGRAMMING_LANGUAGES.has(token) ||
        VERSION_OR_METRIC.test(token) ||
        HANDLE_OR_ISSUE.test(token),
    );
    if (allMeta) return true;
  }
  return false;
}

/**
 * Returns true when the translated text is effectively identical to the source text
 * after stripping symbols and normalizing whitespace/case, allowing zero-mask passthrough.
 */
export function isTranslationUnchanged(source: string, translated: string): boolean {
  const normalize = (value: string) =>
    stripEmojiAndUiIcons(value).replace(/\s+/g, " ").trim().toLowerCase();
  const a = normalize(source);
  const b = normalize(translated);
  return a.length > 0 && a === b;
}

function medianChannel(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function colorDistance(a: Rgb, b: Rgb): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function sampleEdgeBackground(image: ParagraphImagePixels, rect: TranslationRect): Rgb {
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const push = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(image.width - 1, Math.round(x)));
    const cy = Math.max(0, Math.min(image.height - 1, Math.round(y)));
    const offset = (cy * image.width + cx) * 4;
    rs.push(image.data[offset]);
    gs.push(image.data[offset + 1]);
    bs.push(image.data[offset + 2]);
  };
  for (let i = 0; i <= 12; i++) {
    const x = rect.x + (rect.width * i) / 12;
    push(x, rect.y - 2);
    push(x, rect.y + rect.height + 2);
  }
  for (let i = 0; i <= 4; i++) {
    const y = rect.y + (rect.height * i) / 4;
    push(rect.x - 2, y);
    push(rect.x + rect.width + 2, y);
  }
  return [medianChannel(rs), medianChannel(gs), medianChannel(bs)];
}

function analyzeColumnInkRuns(
  image: ParagraphImagePixels,
  rect: TranslationRect,
): { x0: number; runs: InkRun[] } | null {
  const x0 = Math.max(0, Math.floor(rect.x));
  const y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(image.width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(image.height, Math.ceil(rect.y + rect.height));
  const spanW = x1 - x0;
  const spanH = y1 - y0;
  if (spanW < 8 || spanH < 6) return null;

  const bg = sampleEdgeBackground(image, rect);
  let maxDist = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const offset = (y * image.width + x) * 4;
      const dist = Math.hypot(
        image.data[offset] - bg[0],
        image.data[offset + 1] - bg[1],
        image.data[offset + 2] - bg[2],
      );
      if (dist > maxDist) maxDist = dist;
    }
  }
  if (maxDist < 36) return null;

  const inkThreshold = Math.max(28, maxDist * 0.36);
  const colCounts = new Array<number>(spanW).fill(0);
  const colR = new Array<number>(spanW).fill(0);
  const colG = new Array<number>(spanW).fill(0);
  const colB = new Array<number>(spanW).fill(0);

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const offset = (y * image.width + x) * 4;
      const r = image.data[offset];
      const g = image.data[offset + 1];
      const b = image.data[offset + 2];
      const dist = Math.hypot(r - bg[0], g - bg[1], b - bg[2]);
      if (dist >= inkThreshold) {
        const col = x - x0;
        colCounts[col] += 1;
        colR[col] += r;
        colG[col] += g;
        colB[col] += b;
      }
    }
  }

  // Group contiguous non-empty columns into runs (bridging 1px internal gaps).
  const runs: InkRun[] = [];
  let start = -1;
  let pixels = 0;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let lastInk = -1;

  const flush = () => {
    if (start < 0 || lastInk < start || pixels === 0) return;
    runs.push({
      start,
      end: lastInk,
      width: lastInk - start + 1,
      pixels,
      rgb: [Math.round(rSum / pixels), Math.round(gSum / pixels), Math.round(bSum / pixels)],
    });
    start = -1;
    pixels = 0;
    rSum = 0;
    gSum = 0;
    bSum = 0;
    lastInk = -1;
  };

  for (let col = 0; col < spanW; col++) {
    if (colCounts[col] > 0) {
      if (start < 0) start = col;
      lastInk = col;
      pixels += colCounts[col];
      rSum += colR[col];
      gSum += colG[col];
      bSum += colB[col];
    } else if (start >= 0 && col - lastInk > 1) {
      flush();
    }
  }
  flush();
  return { x0, runs };
}

function averageRunsRgb(runs: readonly InkRun[], from: number, to: number): Rgb {
  let pixels = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = from; i < to; i++) {
    pixels += runs[i].pixels;
    r += runs[i].rgb[0] * runs[i].pixels;
    g += runs[i].rgb[1] * runs[i].pixels;
    b += runs[i].rgb[2] * runs[i].pixels;
  }
  if (pixels === 0) return [0, 0, 0];
  return [Math.round(r / pixels), Math.round(g / pixels), Math.round(b / pixels)];
}

/**
 * Trims an isolated leading or trailing UI icon/bullet/emoji from a single-line OCR box
 * using vertical ink projection so the original graphic remains unmasked and cannot
 * pollute text color or font-size estimation.
 */
export function trimEdgeIconsFromBlock(
  image: ParagraphImagePixels | null | undefined,
  block: OcrTextBlock,
): OcrTextBlock {
  const cleanedText = stripEmojiAndUiIcons(block.text);
  if (!image || block.width < 12 || block.height < 6) {
    return { ...block, text: cleanedText };
  }
  const analysis = analyzeColumnInkRuns(image, block);
  if (!analysis || analysis.runs.length < 2) {
    return { ...block, text: cleanedText };
  }

  const { x0, runs } = analysis;
  const h = Math.max(8, block.height);
  let leftIdx = 0;
  let rightIdx = runs.length - 1;

  // Check leading icon (runs[0]).
  const first = runs[0];
  const second = runs[1];
  const leftGap = second.start - first.end - 1;
  const remainingAfterLeft = runs[rightIdx].end - second.start + 1;
  if (
    first.width >= Math.max(3, h * 0.25) &&
    first.width <= h * 1.65 &&
    remainingAfterLeft >= Math.max(10, h * 0.8)
  ) {
    const explicitLeading = hasLeadingIconSymbol(block.text);
    const startsWithSingleCharWord = /^[A-Za-z0-9][.,:]?\s/u.test(cleanedText);
    const restRgb = averageRunsRgb(runs, 1, rightIdx + 1);
    const distinctColor = colorDistance(first.rgb, restRgb) >= 55;
    const wideGapForMultiCharWord =
      !startsWithSingleCharWord && leftGap >= Math.max(3, h * 0.24);
    const tighterGapWithSignal =
      (explicitLeading || distinctColor) && leftGap >= Math.max(2, h * 0.14);
    if (wideGapForMultiCharWord || tighterGapWithSignal) {
      leftIdx = 1;
    }
  }

  // Check trailing icon (runs[rightIdx]).
  if (rightIdx - leftIdx >= 1) {
    const last = runs[rightIdx];
    const prev = runs[rightIdx - 1];
    const rightGap = last.start - prev.end - 1;
    const remainingBeforeRight = prev.end - runs[leftIdx].start + 1;
    if (
      last.width >= Math.max(3, h * 0.25) &&
      last.width <= h * 1.65 &&
      remainingBeforeRight >= Math.max(10, h * 0.8)
    ) {
      const explicitTrailing = hasTrailingIconSymbol(block.text);
      const endsWithSingleCharWord = /\s[A-Za-z0-9][.,:]?$/u.test(cleanedText);
      const restRgb = averageRunsRgb(runs, leftIdx, rightIdx);
      const distinctColor = colorDistance(last.rgb, restRgb) >= 55;
      const wideGapForMultiCharWord =
        !endsWithSingleCharWord && rightGap >= Math.max(3, h * 0.28);
      const tighterGapWithSignal =
        (explicitTrailing || distinctColor) && rightGap >= Math.max(2, h * 0.14);
      if (wideGapForMultiCharWord || tighterGapWithSignal) {
        rightIdx -= 1;
      }
    }
  }

  const tightenLeftPadding = leftIdx === 0 && runs[0].start >= 3;
  if (leftIdx === 0 && rightIdx === runs.length - 1 && !tightenLeftPadding) {
    return { ...block, text: cleanedText };
  }

  const newX =
    leftIdx > 0
      ? Math.max(block.x, x0 + runs[leftIdx].start)
      : tightenLeftPadding
        ? Math.max(block.x, x0 + runs[0].start - 1)
        : block.x;
  const origRight = block.x + block.width;
  const newRight =
    rightIdx < runs.length - 1
      ? Math.min(origRight, x0 + runs[rightIdx].end + 1)
      : origRight;
  const newWidth = Math.max(4, newRight - newX);
  return {
    ...block,
    x: newX,
    width: newWidth,
    text: cleanedText,
  };
}

/**
 * Splits a single-line OCR block into independent spans when it combines distinct
 * segments separated by an inline delimiter (e.g. `Trending repositories · See more`,
 * `Docs | Blog`) or by a wide visual gap with contrasting ink colors.
 */
export function splitMixedLineBlock(
  image: ParagraphImagePixels | null | undefined,
  rawBlock: OcrTextBlock,
): OcrTextBlock[] {
  const edgeTrimmed = trimEdgeIconsFromBlock(image, rawBlock);
  if (!edgeTrimmed.text) return [];

  // Check inline delimiters on raw text (with only leading/trailing icons removed)
  // so inline icon separators like `Settings ☆ Profile` can still split cleanly
  // while leaving the original middle icon unmasked.
  const withoutEdgeSymbols = rawBlock.text
    .replace(LEADING_UI_ICON, "")
    .replace(TRAILING_UI_ICON, "")
    .trim();
  const delimiterParts = withoutEdgeSymbols
    .split(INLINE_SPLIT_DELIMITER)
    .map((part) => stripEmojiAndUiIcons(part))
    .filter(Boolean);

  if (delimiterParts.length >= 2 && delimiterParts.length <= 3) {
    return splitByDelimiterParts(image, edgeTrimmed, delimiterParts);
  }

  if (image && edgeTrimmed.text.includes(" ")) {
    const colorSplit = splitByWideColorGap(image, edgeTrimmed);
    if (colorSplit) return colorSplit;
  }

  return [edgeTrimmed];
}

function splitByDelimiterParts(
  image: ParagraphImagePixels | null | undefined,
  block: OcrTextBlock,
  parts: readonly string[],
): OcrTextBlock[] {
  const totalChars = parts.reduce((sum, part) => sum + part.length, 0);
  if (totalChars === 0) return [block];

  const analysis = image ? analyzeColumnInkRuns(image, block) : null;
  const h = Math.max(8, block.height);
  const results: OcrTextBlock[] = [];
  let cursorX = block.x;
  let consumedChars = 0;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const isLast = i === parts.length - 1;
    let endX = block.x + block.width;
    let nextStartX = endX;

    if (!isLast) {
      consumedChars += part.length;
      const ratio = consumedChars / (totalChars + (parts.length - 1) * 3);
      const expectedX = block.x + block.width * ratio;

      if (analysis && analysis.runs.length >= 2) {
        const { x0, runs } = analysis;
        // Look for a small isolated separator run (like `·` or `|`) near expectedX,
        // or the closest clean gap between runs.
        let bestEnd = expectedX - h * 0.2;
        let bestNext = expectedX + h * 0.2;
        let bestDist = Infinity;

        for (let r = 0; r < runs.length - 1; r++) {
          const runLeft = runs[r];
          const runRight = runs[r + 1];
          const gap = runRight.start - runLeft.end - 1;
          if (gap < Math.max(2, h * 0.14)) continue;

          // Case A: small separator run `runRight` sits between two gaps (e.g. ` · `)
          if (
            r + 2 < runs.length &&
            runRight.width <= h * 0.65 &&
            runs[r + 2].start - runRight.end - 1 >= Math.max(2, h * 0.14)
          ) {
            const sepCenter = x0 + (runRight.start + runRight.end) / 2;
            const dist = Math.abs(sepCenter - expectedX);
            if (dist < bestDist) {
              bestDist = dist;
              bestEnd = x0 + runLeft.end + 2;
              bestNext = x0 + runs[r + 2].start - 1;
            }
          }

          // Case B: direct wide gap between segments
          const gapCenter = x0 + (runLeft.end + runRight.start) / 2;
          const dist = Math.abs(gapCenter - expectedX);
          if (dist < bestDist && gap >= Math.max(3, h * 0.22)) {
            bestDist = dist;
            bestEnd = x0 + runLeft.end + 2;
            bestNext = x0 + runRight.start - 1;
          }
        }

        if (bestDist <= block.width * 0.28 && bestEnd > cursorX + 4 && bestNext < block.x + block.width - 4) {
          endX = bestEnd;
          nextStartX = bestNext;
        } else {
          const pad = Math.min(h * 0.35, block.width * 0.04);
          endX = Math.max(cursorX + 4, expectedX - pad);
          nextStartX = Math.min(block.x + block.width - 4, expectedX + pad);
        }
      } else {
        const pad = Math.min(h * 0.35, block.width * 0.04);
        endX = Math.max(cursorX + 4, expectedX - pad);
        nextStartX = Math.min(block.x + block.width - 4, expectedX + pad);
      }
    }

    const subBlock: OcrTextBlock = {
      ...block,
      text: part,
      x: cursorX,
      width: Math.max(4, endX - cursorX),
    };
    const cleanedSub = trimEdgeIconsFromBlock(image, subBlock);
    if (cleanedSub.text) results.push(cleanedSub);
    cursorX = nextStartX;
  }

  return results.length > 0 ? results : [block];
}

function splitByWideColorGap(
  image: ParagraphImagePixels,
  block: OcrTextBlock,
): OcrTextBlock[] | null {
  const analysis = analyzeColumnInkRuns(image, block);
  if (!analysis || analysis.runs.length < 2) return null;
  const { x0, runs } = analysis;
  const h = Math.max(8, block.height);

  let bestIdx = -1;
  let bestScore = 0;
  for (let i = 0; i < runs.length - 1; i++) {
    const gap = runs[i + 1].start - runs[i].end - 1;
    if (gap < Math.max(8, h * 0.85)) continue;
    const leftRgb = averageRunsRgb(runs, 0, i + 1);
    const rightRgb = averageRunsRgb(runs, i + 1, runs.length);
    const diff = colorDistance(leftRgb, rightRgb);
    if (diff < 55) continue;
    const score = gap * diff;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  if (bestIdx < 0) return null;

  const splitX = x0 + (runs[bestIdx].end + runs[bestIdx + 1].start) / 2;
  const ratio = (splitX - block.x) / Math.max(1, block.width);
  const words = block.text.split(/\s+/);
  if (words.length < 2) return null;

  let bestWordCut = -1;
  let bestWordDist = Infinity;
  let charPos = 0;
  const totalLen = block.text.length;
  for (let w = 0; w < words.length - 1; w++) {
    charPos += words[w].length;
    const wordRatio = charPos / Math.max(1, totalLen);
    const dist = Math.abs(wordRatio - ratio);
    if (dist < bestWordDist) {
      bestWordDist = dist;
      bestWordCut = w + 1;
    }
    charPos += 1;
  }
  if (bestWordCut <= 0 || bestWordCut >= words.length || bestWordDist > 0.25) return null;

  const leftText = words.slice(0, bestWordCut).join(" ").trim();
  const rightText = words.slice(bestWordCut).join(" ").trim();
  if (!leftText || !rightText) return null;

  const leftEnd = Math.min(block.x + block.width, x0 + runs[bestIdx].end + 2);
  const rightStart = Math.max(block.x, x0 + runs[bestIdx + 1].start - 1);
  if (leftEnd - block.x < 6 || block.x + block.width - rightStart < 6) return null;

  return [
    trimEdgeIconsFromBlock(image, {
      ...block,
      text: leftText,
      width: leftEnd - block.x,
    }),
    trimEdgeIconsFromBlock(image, {
      ...block,
      text: rightText,
      x: rightStart,
      width: block.x + block.width - rightStart,
    }),
  ].filter((item) => item.text.length > 0);
}
