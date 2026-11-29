import type { TranslationRect } from "./translationParagraphs";
import type { TranslationLanguage } from "../../../api/translation";

export function sourceFontFamilies(text: string, language: TranslationLanguage = "auto") {
  const prose = text.replace(/`[^`]*`|(?:\.{0,2}\/)[\w/.[\]-]+/gu, " ");
  const eastAsian = prose.match(/[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0;
  const latinCount = prose.match(/[a-z]/gi)?.length ?? 0;
  if (!eastAsian || latinCount > 3 * eastAsian) return ["Segoe UI", "Arial"];
  if (/\p{Script=Hangul}/u.test(text)) return ["Malgun Gothic", "Gulim"];
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text)) return ["Yu Gothic UI", "Meiryo"];
  if (/\p{Script=Han}/u.test(text)) {
    if (language === "ko") return ["Malgun Gothic", "Gulim"];
    if (language === "ja") return ["Yu Gothic UI", "Meiryo"];
    return ["Microsoft YaHei", "Yu Gothic UI", "Malgun Gothic"];
  }
  return ["Segoe UI", "Arial"];
}

export function labelBodyHeight(
  text: string,
  xHeight: number,
  capHeight: number,
  fullHeight: number,
) {
  if (!/[a-z]/.test(text) || !(xHeight > 0)) return fullHeight;
  const mixedCase = /[A-Z]/.test(text);
  const body = mixedCase && capHeight > 0 ? (xHeight + capHeight) / 2 : xHeight;
  return Math.min(fullHeight, body);
}

interface Mask {
  width: number;
  height: number;
  bits: Uint8Array;
  count: number;
}

export interface FontSample {
  text: string;
  rect: TranslationRect;
  background: readonly number[];
  ink?: Mask | null;
}

// Crop both masks to visible ink so OCR padding and Canvas baselines do not
// enter the comparison. Keep physical pixels to preserve real size differences.
function mask(width: number, height: number, at: (x: number, y: number) => number): Mask | null {
  const bits = new Uint8Array(width * height);
  let left = width,
    right = -1,
    top = height,
    bottom = -1,
    count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!at(x, y)) continue;
      bits[y * width + x] = 1;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
      count++;
    }
  }
  if (count < 8) return null;
  const w = right - left + 1,
    h = bottom - top + 1;
  const cropped = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const start = (top + y) * width + left;
    cropped.set(bits.subarray(start, start + w), y * w);
  }
  return { width: w, height: h, bits: cropped, count };
}

export function sourceMask(image: ImageData, sample: FontSample) {
  const { x, y, width, height } = sample.rect;
  const left = Math.floor(x),
    top = Math.floor(y);
  const w = Math.min(image.width - left, Math.ceil(width));
  const h = Math.min(image.height - top, Math.ceil(height));
  if (left < 0 || top < 0 || w < 4 || h < 4 || w > 2044 || h > 96) return null;
  const distances = new Uint8Array(w * h);
  let peak = 0;
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const p = ((top + row) * image.width + left + col) * 4;
      const d = Math.max(
        Math.abs(image.data[p] - sample.background[0]),
        Math.abs(image.data[p + 1] - sample.background[1]),
        Math.abs(image.data[p + 2] - sample.background[2]),
      );
      distances[row * w + col] = d;
      peak = Math.max(peak, d);
    }
  }
  if (peak < 36) return null;
  // A code chip can have its own flat fill. A long constant-color run
  // crossing a column supplies a local background for that column.
  const local = new Int32Array(w).fill(-1);
  const rgb = (p: number) => (image.data[p] << 16) | (image.data[p + 1] << 8) | image.data[p + 2];
  if (w > 3 * h) {
    for (let row = 0; row < h; row++) {
      const offset = ((top + row) * image.width + left) * 4;
      for (let start = 0; start < w;) {
        const color = rgb(offset + start * 4);
        let end = start + 1;
        while (end < w && rgb(offset + end * 4) === color) end++;
        if (end - start >= Math.max(12, h * 1.5) && distances[row * w + start] >= peak * 0.4)
          local.fill(color, start, end);
        start = end;
      }
    }
  }
  const occupied = new Uint8Array(w);
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) {
      const i = row * w + col;
      const p = ((top + row) * image.width + left + col) * 4;
      const fill = local[col];
      if (fill >= 0) distances[i] = Math.min(distances[i], Math.max(Math.abs(image.data[p] - (fill >> 16)),
        Math.abs(image.data[p + 1] - ((fill >> 8) & 255)), Math.abs(image.data[p + 2] - (fill & 255))));
      if (distances[i] >= peak * 0.4) occupied[col] = 1;
    }
  }
  // Ignore a detached gutter mark when the OCR string starts with text.
  let start = 0;
  const first = occupied.indexOf(1);
  const gap = occupied.indexOf(0, first);
  const next = occupied.indexOf(1, gap);
  if (first >= 0 && gap > first && gap - first <= h && next - gap >= h * 0.65 && w - next >= h * 2 && /^\p{L}/u.test(sample.text)) start = next;
  return mask(w, h, (col, row) => Number(col >= start && distances[row * w + col] >= peak * 0.4));
}

function difference(a: Mask, b: Mask) {
  let bestOverlap = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      let overlap = 0;
      for (let y = Math.max(0, -dy); y < Math.min(a.height, b.height - dy); y++) {
        for (let x = Math.max(0, -dx); x < Math.min(a.width, b.width - dx); x++) {
          overlap += a.bits[y * a.width + x] & b.bits[(y + dy) * b.width + x + dx];
        }
      }
      bestOverlap = Math.max(bestOverlap, overlap);
    }
  }
  return 1 - bestOverlap / (a.count + b.count - bestOverlap);
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

export function createFontCalibration(image: ImageData, chineseFont: string, scale: number) {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 128;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || typeof ctx.clearRect !== "function") return undefined;
  const cache = new Map<string, Mask | null>();
  const observed = new WeakMap<FontSample, Mask | null>();
  function observe(sample: FontSample) {
    if (!observed.has(sample)) observed.set(sample, sample.ink === undefined ? sourceMask(image, sample) : sample.ink);
    return observed.get(sample);
  }
  let remainingRenders = 400;
  function render(text: string, font: string, reference: Mask) {
    const key = font + "\n" + text;
    if (cache.has(key)) return cache.get(key);
    ctx!.font = font;
    const m = ctx!.measureText(text);
    const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight) + 4;
    const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) + 4;
    if (
      !(w > 4 && h > 4 && w <= canvas.width && h <= canvas.height) ||
      Math.abs(w - 4 - reference.width) > Math.max(3, reference.width * 0.1) ||
      Math.abs(h - 4 - reference.height) > Math.max(3, reference.height * 0.2)
    )
      return null;
    if (remainingRenders <= 0) return null;
    remainingRenders--;
    ctx!.clearRect(0, 0, w, h);
    ctx!.fillText(
      text,
      Math.ceil(m.actualBoundingBoxLeft) + 2,
      Math.ceil(m.actualBoundingBoxAscent) + 2,
    );
    const rgba = ctx!.getImageData(0, 0, w, h).data;
    const result = mask(w, h, (x, y) => Number(rgba[(y * w + x) * 4 + 3] >= 102));
    if (cache.size < 256) cache.set(key, result);
    return result;
  }
  return (samples: FontSample[], estimate: number, weight: number, label = true, language: TranslationLanguage = "auto") => {
    if (!samples.length || remainingRenders <= 0) return;
    const seen = new Set<string>();
    const refs: { sample: FontSample; text: string; ink: Mask }[] = [];
    for (const sample of [...samples].sort((a, b) => new Set(b.text).size - new Set(a.text).size)) {
      if (
        sample.text.length > 192 ||
        !/\p{L}/u.test(sample.text) ||
        seen.has(sample.text)
      )
        continue;
      const ink = observe(sample);
      if (!ink) continue;
      refs.push({ sample, text: sample.text, ink });
      seen.add(sample.text);
      if (refs.length === 3) break;
    }
    if (!refs.length) return;
    const families = sourceFontFamilies(refs.map(ref => ref.text).join(" "), language);
    const latin = families[0] === "Segoe UI";
    if (refs.length === 1 && new Set(refs[0].text.toLowerCase()).size < (latin ? 4 : 2)) return;
    const scores = [];
    const step = Math.max(1, Math.round(scale));
    const sizes = new Set<number>();
    const center = Math.round(estimate);
    if (center >= 4 && center <= 96) sizes.add(center);
    for (
      let size = Math.max(4, Math.round(estimate * 0.75));
      size <= Math.min(96, estimate * 1.3 + 1);
      size += step
    ) {
      sizes.add(size);
    }
    for (const size of sizes) {
      for (const family of families) {
        for (const bold of [400, 600]) {
          const errors = refs.map(({ text, ink }) => {
            const candidate = render(text, bold + " " + size + 'px "' + family + '"', ink);
            return candidate ? difference(ink, candidate) : 1;
          });
          scores.push({ size, family, bold, error: median(errors), errors });
        }
      }
    }
    scores.sort((a, b) => a.error - b.error);
    const best = scores[0];
    if (
      !remainingRenders ||
      !best ||
      best.error > 0.42 ||
      scores.some(
        (other) => Math.abs(other.size - best.size) > step && other.error < best.error + 0.04,
      )
    )
      return;
    const matching = refs.filter((_, i) => best.errors[i] <= 0.42);
    ctx.font = best.bold + " " + best.size + 'px "' + best.family + '"';
    const xHeight = ctx.measureText("x").actualBoundingBoxAscent;
    const capHeight = ctx.measureText("H").actualBoundingBoxAscent;
    const height = median(
      matching.map(({ text, ink }) => latin ? labelBodyHeight(text, xHeight, capHeight, ink.height) : ink.height),
    );
    ctx.font = weight + " " + best.size + "px " + chineseFont;
    const measured = ctx.measureText("国");
    const chineseHeight = measured.actualBoundingBoxAscent + measured.actualBoundingBoxDescent;
    if (chineseHeight > 0)
      return {
        size: label ? (best.size * height) / chineseHeight : best.size,
        matches(sample: FontSample) {
          const index = refs.findIndex((ref) => ref.sample === sample);
          if (index >= 0) return best.errors[index] <= 0.42;
          const ref = observe(sample);
          if (!ref) return false;
          ctx.font = best.bold + " " + best.size + 'px "' + best.family + '"';
          const m = ctx.measureText(sample.text);
          return (
            Math.abs(m.actualBoundingBoxLeft + m.actualBoundingBoxRight - ref.width) <=
              Math.max(2, ref.width * 0.07) &&
            Math.abs(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent - ref.height) <=
              Math.max(1, ref.height * 0.12)
          );
        },
      };
  };
}
