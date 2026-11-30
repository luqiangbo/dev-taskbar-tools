import type { OcrTextBlock } from "../../../api/screenshotTypes";
import { hasLeadingIconSymbol, splitMixedLineBlock } from "./translationTextFilter";

export interface TranslationRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TranslationParagraph {
  id: number;
  text: string;
  rect: TranslationRect;
  memberRects: TranslationRect[];
  memberIds: number[];
  lineHeight: number;
  isMultiLine: boolean;
}

const LIST_MARKER =
  /^\s*(?:[-–—•·▪▸►▶◦○●*+☑☐✓✔✗✕→⇒]|\[[ xX✓✔]?\]|(?:\d{1,3}|[a-zA-Z])[.)]|\([a-zA-Z0-9]{1,3}\))\s+/u;
const MENU_ELLIPSIS = /(?:\.{2,}|…|>|›|»)\s*$/u;
const TERMINAL_PUNCT = /[.!?。！？:：;；]\s*$/u;
const CONTINUATION_PUNCT = /[,;:\-/—–(（]\s*$/u;
const CJK_CHAR = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const SENTENCE_STARTER_CAPITAL =
  /^(?:I|The|A|An|This|That|These|Those|It|We|You|They|There|Here|Please|Note|Warning|Tip|Click|Select|Choose|Use|Make|Add|Check|Ensure|Open|Run|Set|Enable|Disable|Install|Update|Create|Remove|Delete|Follow|Keep|Avoid|Verify)\b/u;

export interface ParagraphImagePixels {
  width: number;
  height: number;
  data: ArrayLike<number>;
}

function samplePixelRgb(
  image: ParagraphImagePixels,
  x: number,
  y: number,
): [number, number, number] {
  const cx = Math.max(0, Math.min(image.width - 1, Math.round(x)));
  const cy = Math.max(0, Math.min(image.height - 1, Math.round(y)));
  const offset = (cy * image.width + cx) * 4;
  return [image.data[offset], image.data[offset + 1], image.data[offset + 2]];
}

function medianChannel(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Detects whether a compact graphical icon/checkbox/bullet sits in the left gutter
 * immediately preceding an OCR line (e.g. GitHub markdown checkboxes `☑` or menu icons).
 */
export function hasLeftGutterIcon(
  image: ParagraphImagePixels | null | undefined,
  rect: TranslationRect,
): boolean {
  if (!image || image.width < 12 || image.height < 12) return false;
  const h = Math.max(8, rect.height);
  const gx0 = Math.max(0, Math.floor(rect.x - h * 2.1));
  const gx1 = Math.max(0, Math.floor(rect.x - Math.max(2, h * 0.2)));
  const gy0 = Math.max(0, Math.floor(rect.y));
  const gy1 = Math.min(image.height, Math.ceil(rect.y + rect.height));
  if (gx1 - gx0 < 5 || gy1 - gy0 < 6) return false;

  // Estimate background color from pixels directly above/below the gutter strip and
  // in the thin gap right between the icon and the text.
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const pushSample = (x: number, y: number) => {
    const [r, g, b] = samplePixelRgb(image, x, y);
    rs.push(r);
    gs.push(g);
    bs.push(b);
  };
  for (let i = 0; i <= 6; i++) {
    const x = gx0 + ((gx1 - gx0) * i) / 6;
    if (gy0 >= 2) pushSample(x, gy0 - 2);
    if (gy1 + 2 < image.height) pushSample(x, gy1 + 2);
  }
  const gapX = Math.max(0, Math.floor(rect.x - 1));
  for (let i = 0; i <= 4; i++) {
    pushSample(gapX, gy0 + ((gy1 - gy0) * i) / 4);
  }
  const bg: [number, number, number] = [medianChannel(rs), medianChannel(gs), medianChannel(bs)];

  let fgCount = 0;
  let totalCount = 0;
  let minY = gy1;
  let maxY = gy0;
  let maxX = gx0;
  for (let y = gy0; y < gy1; y++) {
    for (let x = gx0; x < gx1; x++) {
      totalCount += 1;
      const offset = (y * image.width + x) * 4;
      const dist = Math.hypot(
        image.data[offset] - bg[0],
        image.data[offset + 1] - bg[1],
        image.data[offset + 2] - bg[2],
      );
      if (dist >= 34) {
        fgCount += 1;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x > maxX) maxX = x;
      }
    }
  }
  if (totalCount === 0 || fgCount < 4) return false;
  const fillRatio = fgCount / totalCount;
  const verticalSpan = maxY - minY + 1;
  // Require a distinct bounded icon or bullet dot (not a solid sidebar seam touching the text edge).
  const separatedFromText = rect.x - maxX >= 2;
  return (
    fillRatio >= 0.02 &&
    fillRatio <= 0.85 &&
    verticalSpan >= Math.max(3, h * 0.16) &&
    separatedFromText
  );
}

function hasSameLinePeer(blocks: readonly OcrTextBlock[], index: number): boolean {
  const current = blocks[index];
  const centerY = current.y + current.height / 2;
  for (let i = 0; i < blocks.length; i++) {
    if (i === index) continue;
    const other = blocks[i];
    if (!other.text.trim()) continue;
    const otherCenterY = other.y + other.height / 2;
    const tolerance = Math.max(current.height, other.height) * 0.52;
    if (Math.abs(otherCenterY - centerY) <= tolerance) {
      return true;
    }
  }
  return false;
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function horizontalOverlapRatio(a: TranslationRect, b: TranslationRect): number {
  const left = Math.max(a.x, b.x);
  const right = Math.min(a.x + a.width, b.x + b.width);
  const overlap = Math.max(0, right - left);
  const minWidth = Math.max(1, Math.min(a.width, b.width));
  return overlap / minWidth;
}

function isLikelyContinuation(prevText: string, nextText: string): boolean {
  const prev = prevText.trim();
  const next = nextText.trim();
  if (!prev || !next) return false;
  if (CONTINUATION_PUNCT.test(prev)) return true;
  if (/^[a-z]/u.test(next) && !TERMINAL_PUNCT.test(prev)) return true;
  return false;
}

const STRUCTURED_LINE_PREFIX = /^[a-z][a-z0-9_-]*(?:\([^)]{1,24}\))?:\s+/u;
const CLOSED_TAG_ENDING = /(?:\(#\d+\)|\[[^\]]+\])\s*$/u;

function isLikelyMenuOrLabel(
  prev: OcrTextBlock,
  next: OcrTextBlock,
  paragraphMaxWidth: number,
  columnMaxWidth: number,
): boolean {
  const prevText = prev.text.trim();
  const nextText = next.text.trim();
  if (MENU_ELLIPSIS.test(prevText)) return true;
  if (LIST_MARKER.test(nextText)) return true;
  if (STRUCTURED_LINE_PREFIX.test(nextText) || CLOSED_TAG_ENDING.test(prevText)) return true;
  // A single short word (without a hyphenated line break) is a UI label/item, not wrapped prose.
  const prevWords = wordCount(prevText);
  const nextWords = wordCount(nextText);
  if (prevWords <= 1 && prevText.length < 18 && !/[a-zA-Z]-$/u.test(prevText)) {
    return true;
  }
  // Short Title-Case or short multi-word UI menu items (e.g. "New File" / "Open Folder")
  const prevShort = prevText.length < 22 && prevWords <= 3;
  const nextShort = nextText.length < 22 && nextWords <= 3;
  if (prevShort && !isLikelyContinuation(prevText, nextText)) {
    if (/^[A-Z0-9\p{Script=Han}]/u.test(nextText)) return true;
    if (nextShort) return true;
  }
  // Geometric full-width wrap rule (standard layout-analysis heuristic):
  // Only merge consecutive lines into a paragraph when the previous line actually ran
  // close to the shared column right margin (or explicitly hyphenated / continued with comma).
  const effectiveRefWidth = Math.max(paragraphMaxWidth, columnMaxWidth);
  const explicitWrap = /[a-zA-Z]-$/u.test(prevText) || CONTINUATION_PUNCT.test(prevText);
  if (!explicitWrap && effectiveRefWidth > 0 && prev.width < effectiveRefWidth * 0.8) {
    return true;
  }
  // Previous line ended with sentence punctuation and stopped well short of paragraph width -> paragraph break.
  if (
    TERMINAL_PUNCT.test(prevText) &&
    paragraphMaxWidth > 0 &&
    prev.width < paragraphMaxWidth * 0.78
  ) {
    return true;
  }
  // Conservative English checklist / bullet-less list protection:
  // If the next line starts with a capital letter while the previous line did NOT end with
  // continuation punctuation, treat them as separate list/checklist items unless the previous
  // line clearly wrapped at the shared column right margin (e.g. prose continuing with a proper noun).
  if (/^[A-Z]/u.test(nextText) && !CONTINUATION_PUNCT.test(prevText)) {
    if (!TERMINAL_PUNCT.test(prevText)) {
      if (SENTENCE_STARTER_CAPITAL.test(nextText)) return true;
      if (effectiveRefWidth <= 0 || prev.width < effectiveRefWidth * 0.88) {
        return true;
      }
      // Even at similar widths, two consecutive lines without terminal punctuation that both start
      // with uppercase and look like standalone checklist clauses should not merge.
      if (prevWords <= 10 && nextWords <= 10) return true;
    }
  }
  // CJK lines without terminal punctuation only merge if previous line reached near full width.
  if (
    CJK_CHAR.test(prevText.slice(-1)) &&
    CJK_CHAR.test(nextText[0]) &&
    !CONTINUATION_PUNCT.test(prevText) &&
    columnMaxWidth > 0 &&
    prev.width < columnMaxWidth * 0.82
  ) {
    return true;
  }
  return false;
}

function canMergeLines(
  paragraph: {
    rect: TranslationRect;
    last: OcrTextBlock;
    lastHasPeer: boolean;
    lineHeights: number[];
    maxLineWidth: number;
  },
  next: OcrTextBlock,
  nextHasPeer: boolean,
  nextHasGutterIcon: boolean,
  columnMaxWidth: number,
): boolean {
  if (paragraph.lastHasPeer || nextHasPeer || nextHasGutterIcon) return false;
  const prev = paragraph.last;
  const avgHeight =
    paragraph.lineHeights.reduce((sum, value) => sum + value, 0) / paragraph.lineHeights.length;
  const heightRatio = Math.max(avgHeight, next.height) / Math.max(1, Math.min(avgHeight, next.height));
  if (heightRatio > 1.38) return false;

  const verticalGap = next.y - (prev.y + prev.height);
  if (verticalGap < -avgHeight * 0.35 || verticalGap > avgHeight * 0.85) return false;

  const overlap = horizontalOverlapRatio(paragraph.rect, next);
  if (overlap < 0.25) return false;

  const leftDelta = Math.abs(next.x - paragraph.rect.x);
  const prevLeftDelta = Math.abs(next.x - prev.x);
  const centerDelta = Math.abs(
    next.x + next.width / 2 - (paragraph.rect.x + paragraph.rect.width / 2),
  );
  const firstLineIndent =
    paragraph.lineHeights.length === 1 &&
    prev.x > next.x &&
    prev.x - next.x <= avgHeight * 3.5 &&
    Math.abs(prev.x + prev.width - (next.x + next.width)) <= avgHeight * 2.5;
  const aligned =
    leftDelta <= Math.max(avgHeight * 1.5, 18) ||
    prevLeftDelta <= Math.max(avgHeight * 1.5, 18) ||
    centerDelta <= Math.max(avgHeight * 1.4, 16) ||
    firstLineIndent;
  if (!aligned) return false;

  if (isLikelyMenuOrLabel(prev, next, paragraph.maxLineWidth, columnMaxWidth)) return false;

  return true;
}

export function joinParagraphTexts(lines: readonly string[]): string {
  let result = "";
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (!result) {
      result = line;
      continue;
    }
    if (/[a-zA-Z]-$/u.test(result) && /^[a-z]/u.test(line)) {
      result = result.slice(0, -1) + line;
      continue;
    }
    const prevLast = result.slice(-1);
    const nextFirst = line[0];
    if (CJK_CHAR.test(prevLast) && CJK_CHAR.test(nextFirst)) {
      result += line;
    } else {
      result += " " + line;
    }
  }
  return result;
}

/**
 * Conservatively merges consecutive wrapped prose lines (especially English documentation) into
 * coherent paragraphs while keeping checklists, software menu items, multi-column rows,
 * headings, and bullet lists isolated line-by-line.
 */
export function mergeTranslationParagraphs(
  rawBlocks: readonly OcrTextBlock[],
  image?: ParagraphImagePixels | null,
): TranslationParagraph[] {
  const indexed: Array<{ block: OcrTextBlock; originalIndex: number; hadLeadingMarker: boolean }> =
    [];
  rawBlocks.forEach((rawBlock, originalIndex) => {
    if (!rawBlock.text.trim()) return;
    const rawHasLeadingMarker =
      LIST_MARKER.test(rawBlock.text) || hasLeadingIconSymbol(rawBlock.text);
    const parts = splitMixedLineBlock(image, rawBlock);
    parts.forEach((block, partIndex) => {
      if (block.text.trim().length > 0) {
        const iconTrimmed = partIndex === 0 && block.x > rawBlock.x + 2;
        indexed.push({
          block,
          originalIndex,
          hadLeadingMarker: partIndex === 0 && (rawHasLeadingMarker || iconTrimmed),
        });
      }
    });
  });
  if (!indexed.length) return [];

  const blocks = indexed.map((item) => item.block);
  const peers = blocks.map((_, idx) => hasSameLinePeer(blocks, idx));
  const gutterIcons = indexed.map(
    (item) => item.hadLeadingMarker || hasLeftGutterIcon(image, item.block),
  );

  // Estimate column reference width among left-aligned sibling lines so non-full lines are recognized.
  const columnMaxWidths = blocks.map((block) => {
    let maxW = block.width;
    const tol = Math.max(block.height * 1.5, 18);
    for (const other of blocks) {
      if (Math.abs(other.x - block.x) <= tol) {
        maxW = Math.max(maxW, other.width);
      }
    }
    return maxW;
  });

  const groups: Array<{
    lines: string[];
    memberRects: TranslationRect[];
    memberIds: number[];
    rect: TranslationRect;
    last: OcrTextBlock;
    lastHasPeer: boolean;
    lineHeights: number[];
    maxLineWidth: number;
  }> = [];

  for (let i = 0; i < indexed.length; i++) {
    const { block, originalIndex } = indexed[i];
    const hasPeer = peers[i];
    const rect: TranslationRect = {
      x: block.x,
      y: block.y,
      width: block.width,
      height: block.height,
    };

    const previous = groups[groups.length - 1];
    if (
      previous &&
      canMergeLines(previous, block, hasPeer, gutterIcons[i], columnMaxWidths[i])
    ) {
      const minX = Math.min(previous.rect.x, rect.x);
      const minY = Math.min(previous.rect.y, rect.y);
      const maxX = Math.max(previous.rect.x + previous.rect.width, rect.x + rect.width);
      const maxY = Math.max(previous.rect.y + previous.rect.height, rect.y + rect.height);
      previous.rect = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
      previous.lines.push(block.text);
      previous.memberRects.push(rect);
      previous.memberIds.push(originalIndex);
      previous.last = block;
      previous.lastHasPeer = hasPeer;
      previous.lineHeights.push(block.height);
      previous.maxLineWidth = Math.max(previous.maxLineWidth, block.width);
    } else {
      groups.push({
        lines: [block.text],
        memberRects: [rect],
        memberIds: [originalIndex],
        rect,
        last: block,
        lastHasPeer: hasPeer,
        lineHeights: [block.height],
        maxLineWidth: block.width,
      });
    }
  }

  return groups.map((group, id) => {
    const sortedHeights = [...group.lineHeights].sort((a, b) => a - b);
    const medianHeight = sortedHeights[Math.floor(sortedHeights.length / 2)];
    return {
      id,
      text: joinParagraphTexts(group.lines),
      rect: group.rect,
      memberRects: group.memberRects,
      memberIds: group.memberIds,
      lineHeight: medianHeight,
      isMultiLine: group.lines.length > 1,
    };
  });
}
