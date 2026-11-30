import { describe, expect, it, vi } from "vitest";
import {
  isTranslationUnchanged,
  shouldSkipTranslation,
  splitMixedLineBlock,
  stripEmojiAndUiIcons,
  trimEdgeIconsFromBlock,
} from "./translationTextFilter";
import { TranslationTask } from "../hooks/translationTask";
import { buildTranslationAppearance } from "./translationAppearance";
import type { OcrResult, OcrTextBlock } from "../../../api/screenshotTypes";
import type { TranslationSettings } from "../../../api/translation";

function createDarkCanvas(width: number, height: number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = 24;
    data[i * 4 + 1] = 28;
    data[i * 4 + 2] = 36;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

function paintRect(
  image: { width: number; height: number; data: Uint8ClampedArray },
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rgb: [number, number, number],
) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const offset = (y * image.width + x) * 4;
      image.data[offset] = rgb[0];
      image.data[offset + 1] = rgb[1];
      image.data[offset + 2] = rgb[2];
    }
  }
}

describe("图标/符号/Emoji 屏蔽与纯文字翻译过滤", () => {
  it("剥离首尾 UI 图标符号与句中 Emoji，仅保留干净自然语言文字", () => {
    expect(stripEmojiAndUiIcons("☆ Star")).toBe("Star");
    expect(stripEmojiAndUiIcons("● Go ☆ 26.5k")).toBe("Go 26.5k");
    expect(stripEmojiAndUiIcons("Fast 🚀 and clean 🎉")).toBe("Fast and clean");
    expect(stripEmojiAndUiIcons("🔥 Trending repositories")).toBe("Trending repositories");
    expect(stripEmojiAndUiIcons("Save As...")).toBe("Save As...");
    expect(stripEmojiAndUiIcons("AGPL-3.0.")).toBe("AGPL-3.0.");
  });

  it("识别无需翻译的仓库名、语言+数字计数、纯符号与快捷键并直接跳过", () => {
    for (const skip of [
      "BaaRai/ARTEX",
      "elementalsouls/Claude-BugHunter",
      "● Go ☆ 26.5k",
      "Python ☆ 29.7k",
      "26.5k",
      "v2.4.1",
      "Ctrl+N",
      "🔥✨☆",
      "https://github.com/owner/repo",
      "#1234",
    ]) {
      expect(shouldSkipTranslation(skip), skip).toBe(true);
    }

    for (const keep of [
      "Trending repositories",
      "See more",
      "Star",
      "A Claude Code skill bundle for bug hunting",
      "Fast 🚀 and clean",
    ]) {
      expect(shouldSkipTranslation(keep), keep).toBe(false);
    }
  });

  it("像素投影裁剪左侧独立图标但不会误裁句首单字母单词 A", () => {
    const img = createDarkCanvas(220, 40);
    // Paint left star icon [10..20, 10..22] + gap [21..26] + text strokes [27..70, 11..21]
    paintRect(img, 10, 10, 20, 22, [150, 158, 168]);
    paintRect(img, 27, 11, 70, 21, [230, 234, 240]);

    const starBlock: OcrTextBlock = {
      text: "☆ Star",
      x: 8,
      y: 8,
      width: 66,
      height: 18,
      confidence: 0.96,
    };
    const trimmed = trimEdgeIconsFromBlock(img, starBlock);
    expect(trimmed.text).toBe("Star");
    expect(trimmed.x).toBeGreaterThanOrEqual(25);
    expect(trimmed.x + trimmed.width).toBe(starBlock.x + starBlock.width);

    // Paint sentence starting with single-letter word "A " in same color as rest of text:
    // "A" at [10..17, 11..21], normal space gap [18..22], "Claude..." at [23..180, 11..21]
    const sentenceImg = createDarkCanvas(220, 40);
    paintRect(sentenceImg, 10, 11, 17, 21, [225, 228, 234]);
    paintRect(sentenceImg, 23, 11, 180, 21, [225, 228, 234]);
    const sentenceBlock: OcrTextBlock = {
      text: "A Claude Code skill bundle",
      x: 8,
      y: 8,
      width: 176,
      height: 18,
      confidence: 0.96,
    };
    const kept = trimEdgeIconsFromBlock(sentenceImg, sentenceBlock);
    expect(kept.text).toBe("A Claude Code skill bundle");
    expect(kept.x).toBe(8);
  });

  it("将包含左侧图标与中间分隔符的同行混色文本拆分为独立子块，保留原图图标与分隔符", () => {
    const img = createDarkCanvas(320, 40);
    // Left trend icon [10..22] + gap [23..29] + "Trending repositories" gray [30..185]
    // + gap [186..193] + middle dot `·` [194..197] + gap [198..205] + "See more" blue [206..275]
    paintRect(img, 10, 10, 22, 22, [145, 152, 161]);
    paintRect(img, 30, 11, 185, 21, [145, 152, 161]);
    paintRect(img, 194, 15, 197, 17, [145, 152, 161]);
    paintRect(img, 206, 11, 275, 21, [68, 147, 248]);

    const mixed: OcrTextBlock = {
      text: "Trending repositories · See more",
      x: 8,
      y: 8,
      width: 272,
      height: 18,
      confidence: 0.96,
    };
    const parts = splitMixedLineBlock(img, mixed);
    expect(parts.map((p) => p.text)).toEqual(["Trending repositories", "See more"]);
    // Left icon [10..22] stays strictly outside the first text span
    expect(parts[0].x).toBeGreaterThanOrEqual(28);
    // Middle dot [194..197] stays strictly between the two spans (unmasked)
    expect(parts[0].x + parts[0].width).toBeLessThan(194);
    expect(parts[1].x).toBeGreaterThan(197);
  });

  it("翻译任务跳过无需翻译块，译文未变化块在排版层零遮罩透传", async () => {
    const source: OcrResult = {
      engine: "onnx",
      text: "BaaRai/ARTEX\n● Go ☆ 26.5k\nFast 🚀 build",
      blocks: [
        { text: "BaaRai/ARTEX", x: 10, y: 10, width: 120, height: 18, confidence: 0.98 },
        { text: "● Go ☆ 26.5k", x: 10, y: 40, width: 120, height: 18, confidence: 0.96 },
        { text: "Fast 🚀 build", x: 10, y: 70, width: 140, height: 18, confidence: 0.97 },
      ],
    };
    const settings = () =>
      Promise.resolve<TranslationSettings>({
        provider: "openai",
        source: "auto",
        target: "zh",
        deeplFree: true,
        baiduAppId: "",
        formatWarning: null,
        deeplKeyConfigured: false,
        baiduKeyConfigured: false,
      });
    const execute = vi.fn().mockResolvedValue([{ id: 0, text: "快速 🚀 构建" }]);
    const task = new TranslationTask(vi.fn());
    task.toggle();
    task.start(source, settings, execute);
    for (let i = 0; i < 8; i++) await Promise.resolve();

    expect(execute).toHaveBeenCalledOnce();
    expect(execute.mock.calls[0][0].blocks).toEqual([{ id: 0, text: "Fast build" }]);
    expect(task.state.blocks).toEqual([{ id: 0, text: "快速 构建" }]);

    // Zero-mask passthrough when translated text is identical to original
    expect(isTranslationUnchanged("Claude Code", "Claude Code")).toBe(true);
    expect(isTranslationUnchanged("Star", "星标")).toBe(false);

    const width = 200;
    const height = 80;
    const data = new Uint8ClampedArray(width * height * 4).fill(250);
    const fillRect = vi.fn();
    const fillText = vi.fn();
    const ctx = {
      font: "",
      fillStyle: "",
      textBaseline: "",
      save: vi.fn(),
      restore: vi.fn(),
      drawImage: vi.fn(),
      fillRect,
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      fillText,
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      measureText(text: string) {
        const px = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 10);
        return {
          width: text.length * px,
          actualBoundingBoxAscent: px * 0.8,
          actualBoundingBoxDescent: px * 0.2,
          actualBoundingBoxLeft: 0,
          actualBoundingBoxRight: text.length * px,
        };
      },
    };
    const base = {
      width,
      height,
      getContext: () => ({ getImageData: () => ({ width, height, data }) }),
    } as unknown as HTMLCanvasElement;
    vi.stubGlobal("document", { createElement: () => ({ getContext: () => ctx }) });
    try {
      const appearance = buildTranslationAppearance(
        base,
        {
          engine: "onnx",
          text: "Claude Code\nSee more",
          blocks: [
            { text: "Claude Code", x: 10, y: 10, width: 100, height: 18, confidence: 0.98 },
            { text: "See more", x: 10, y: 40, width: 80, height: 18, confidence: 0.98 },
          ],
        },
        [
          { id: 0, text: "Claude Code" },
          { id: 1, text: "查看更多" },
        ],
      );
      expect(appearance.layouts).toHaveLength(1);
      expect(appearance.layouts[0].lines.join("")).toBe("查看更多");
      expect(appearance.pairs).toHaveLength(1);
      expect(appearance.pairs[0].translated).toBe("查看更多");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
