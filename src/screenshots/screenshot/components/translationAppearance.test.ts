import { describe, expect, it, vi } from "vitest";
import { mergeTranslationParagraphs } from "./translationParagraphs";
import {
  fitTranslationText,
  probeRightWhitespace,
  refineOcrBlockInkRect,
  sampleTranslationBackground,
  sampleTranslationStyle,
  translationExportBackground,
  buildTranslationAppearance,
} from "./translationAppearance";

describe("原位置译文排版", () => {
  it("同列不同原文行数共享字号；拥挤段落只缩小自己，标题保持层级", () => {
    const width = 480, height = 210;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    const ctx = {
      font: "", save: vi.fn(), restore: vi.fn(), drawImage: vi.fn(), fillRect: vi.fn(),
      beginPath: vi.fn(), rect: vi.fn(), clip: vi.fn(), fillText: vi.fn(),
      measureText(text: string) {
        const px = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 10);
        return { width: text.length * px, actualBoundingBoxAscent: px * 0.8, actualBoundingBoxDescent: px * 0.2 };
      },
    };
    const base = {width, height, getContext: () => ({getImageData: () => ({width, height, data})})} as unknown as HTMLCanvasElement;
    vi.stubGlobal("document", {createElement: () => ({getContext: () => ctx})});
    try {
      const blocks = [
        {text: "Summary", x: 12, y: 4, width: 260, height: 34},
        {text: "The static route continues to the next", x: 34, y: 64, width: 350, height: 20},
        {text: "segment in this example.", x: 34, y: 90, width: 265, height: 20},
        {text: "Another route starts here.", x: 34, y: 136, width: 300, height: 22},
      ].map(b => ({...b, confidence: 0.6}));
      const groups = mergeTranslationParagraphs(blocks);
      expect(groups.map(g => g.memberIds)).toEqual([[0], [1,2], [3]]);
      const render = (last: string) => buildTranslationAppearance(base,
        {engine: "onnx", text: "", blocks}, ["摘要","短正文",last].map((text,id) => ({id,text})),groups,1,true);
      const [title, first, second] = render("第二段").layouts;
      expect(first.fontSize).toBeCloseTo(16.8);
      expect(second.fontSize).toBeCloseTo(first.fontSize);
      expect(title.fontSize).toBeGreaterThan(first.fontSize);
      const tight = render("这个段落需要使用更多空间".repeat(8));
      expect(tight.layouts[1].fontSize).toBeCloseTo(first.fontSize);
      expect(tight.layouts[2].fontSize).toBeLessThan(second.fontSize);
    } finally { vi.unstubAllGlobals(); }
  });
  const measure = (text: string, size: number) => Array.from(text).length * size;
  it("较长译文自动换行缩小，完整留在原文字区域内", () => {
    const text = "这是用于验证文字覆盖的较长中文译文";
    const layout = fitTranslationText(text, 80, 24, measure);
    expect(layout.lines.join("")).toBe(text);
    expect(layout.lines.every((line) => measure(line, layout.fontSize) <= 80)).toBe(true);
    expect(layout.lines.length * layout.lineHeight).toBeLessThanOrEqual(24);
  });
  it("物理像素同比缩放时布局比例保持一致，不拆开 Unicode 字符", () => {
    const text = "中文🙂日本語한국어";
    const normal = fitTranslationText(text, 100, 20, measure);
    const scaled = fitTranslationText(text, 200, 40, measure);
    expect(normal.lines.join("")).toBe(text);
    expect(scaled.lines).toEqual(normal.lines);
    expect(Math.abs(scaled.fontSize / normal.fontSize - 2)).toBeLessThan(0.01);
  });
  it("按周边背景选择深浅文字，边缘文字不会读取图片之外", () => {
    for (const [value, color] of [
      [245, "#171717"],
      [20, "#ffffff"],
    ] as const) {
      const pixels = new Uint8ClampedArray(10 * 10 * 4).fill(value);
      const sampled = sampleTranslationBackground(
        { width: 10, height: 10, data: pixels },
        { x: 0, y: 0, width: 5, height: 5 },
      );
      expect(sampled.color).toBe(color);
      expect(sampled.background).toBe(`rgb(${value}, ${value}, ${value})`);
    }
  });
  it("从框内前景像素还原真实文字颜色与墨迹边界，并区分字重", () => {
    const width = 40;
    const height = 24;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      data[i * 4] = 250;
      data[i * 4 + 1] = 250;
      data[i * 4 + 2] = 250;
      data[i * 4 + 3] = 255;
    }
    // Paint blue link strokes inside [8..28, 6..18]
    for (let y = 6; y <= 18; y++) {
      for (const x of [8, 9, 18, 19, 27, 28]) {
        const offset = (y * width + x) * 4;
        data[offset] = 25;
        data[offset + 1] = 113;
        data[offset + 2] = 194;
      }
    }
    const sampled = sampleTranslationStyle(
      { width, height, data },
      { x: 4, y: 2, width: 32, height: 20 },
    );
    expect(sampled.background).toBe("rgb(250, 250, 250)");
    expect(sampled.color).toBe("rgb(25, 113, 194)");
    expect(sampled.fontWeight).toBe(400);
    expect(sampled.inkRect).toMatchObject({ x: 8, y: 6, width: 21, height: 13 });

    const tightened = refineOcrBlockInkRect(
      { width, height, data },
      { text: "Link", x: 4, y: 2, width: 32, height: 20, confidence: 0.98 },
    );
    expect(tightened.x).toBe(7);
    expect(tightened.y).toBe(5);
    expect(tightened.width).toBe(23);
    expect(tightened.height).toBe(15);
  });
  it("右侧空白探测会在遇到相邻文字或图标前停止，渐变背景识别上下边缘色差", () => {
    const width = 120;
    const height = 30;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      const shade = 220 + Math.round((y / (height - 1)) * 28);
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        data[offset] = shade;
        data[offset + 1] = shade;
        data[offset + 2] = shade;
        data[offset + 3] = 255;
      }
    }
    const styled = sampleTranslationStyle(
      { width, height, data },
      { x: 10, y: 4, width: 40, height: 22 },
    );
    expect(styled.gradient).not.toBeNull();

    // Flat background for whitespace probing with a dark icon at x = 80
    const flat = new Uint8ClampedArray(width * height * 4).fill(245);
    for (let y = 4; y < 24; y++) {
      const offset = (y * width + 80) * 4;
      flat[offset] = 30;
      flat[offset + 1] = 30;
      flat[offset + 2] = 30;
    }
    const extraBeforeIcon = probeRightWhitespace(
      { width, height, data: flat },
      { x: 10, y: 4, width: 40, height: 20 },
      [],
      [245, 245, 245],
    );
    expect(extraBeforeIcon).toBe(30);

    const extraBeforeNeighbor = probeRightWhitespace(
      { width, height, data: flat },
      { x: 10, y: 4, width: 40, height: 20 },
      [{ x: 64, y: 4, width: 20, height: 20 }],
      [245, 245, 245],
    );
    expect(extraBeforeNeighbor).toBe(10);
  });
  it("右侧空白探测会在相邻块和异色像素前安全停止，且墨迹裁剪能收紧 OCR 外扩边框", () => {
    const width = 160;
    const height = 40;
    const data = new Uint8ClampedArray(width * height * 4).fill(245);
    // Paint a dark obstacle at x = 110
    for (let y = 0; y < height; y++) {
      const offset = (y * width + 110) * 4;
      data[offset] = 20;
      data[offset + 1] = 20;
      data[offset + 2] = 20;
    }
    const extraBeforeObstacle = probeRightWhitespace(
      { width, height, data },
      { x: 10, y: 10, width: 60, height: 18 },
      [],
      [245, 245, 245],
    );
    expect(extraBeforeObstacle).toBe(40);
    const extraBeforeNeighbor = probeRightWhitespace(
      { width, height, data },
      { x: 10, y: 10, width: 60, height: 18 },
      [{ x: 96, y: 10, width: 40, height: 18 }],
      [245, 245, 245],
    );
    expect(extraBeforeNeighbor).toBe(22);

    // Paint tight dark text inside [16..56, 13..25] inside a wider OCR box [10..66, 8..30]
    for (let y = 13; y <= 25; y++) {
      for (let x = 16; x <= 56; x += 4) {
        const offset = (y * width + x) * 4;
        data[offset] = 20;
        data[offset + 1] = 20;
        data[offset + 2] = 20;
      }
    }
    const refined = refineOcrBlockInkRect(
      { width, height, data },
      { text: "Settings", x: 10, y: 8, width: 56, height: 22, confidence: 0.98 },
    );
    expect(refined.x).toBe(15);
    expect(refined.y).toBe(12);
    expect(refined.width).toBeLessThan(46);
    expect(refined.height).toBeLessThan(18);
  });
  it("核心笔画极值采样跳过抗锯齿灰边与 ClearType 彩边，低对比度自动提亮到 WCAG AA 且剥离链接下划线", () => {
    // 1. Dark background with anti-aliased dim halos + slight ClearType cyan/red tint around bright white core strokes.
    const width = 60;
    const height = 28;
    const dark = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      dark[i * 4] = 24;
      dark[i * 4 + 1] = 28;
      dark[i * 4 + 2] = 36;
      dark[i * 4 + 3] = 255;
    }
    // Paint abundant semi-transparent gray halos around [8..50, 6..18]
    for (let y = 6; y <= 18; y++) {
      for (let x = 8; x <= 50; x += 2) {
        const offset = (y * width + x) * 4;
        dark[offset] = 95;
        dark[offset + 1] = 102;
        dark[offset + 2] = 112;
      }
    }
    // Paint crisp core strokes with slight ClearType fringe (chroma <= 20)
    for (let y = 8; y <= 16; y++) {
      for (const x of [12, 22, 32, 42]) {
        const offset = (y * width + x) * 4;
        dark[offset] = 236;
        dark[offset + 1] = 242;
        dark[offset + 2] = 248;
      }
    }
    // Paint a continuous underline at y = 21 with a clean gap at y = 19..20
    for (let x = 8; x <= 50; x++) {
      const offset = (21 * width + x) * 4;
      dark[offset] = 90;
      dark[offset + 1] = 160;
      dark[offset + 2] = 245;
    }
    const sampledDark = sampleTranslationStyle(
      { width, height, data: dark },
      { x: 4, y: 2, width: 52, height: 24 },
    );
    // Core pixels neutralized to crisp near-white grayscale (R === G === B >= 230), not washed-out gray!
    expect(sampledDark.textRgb[0]).toBe(sampledDark.textRgb[1]);
    expect(sampledDark.textRgb[1]).toBe(sampledDark.textRgb[2]);
    expect(sampledDark.textRgb[0]).toBeGreaterThanOrEqual(230);
    // Underline at y=21 stripped so inkRect stops at glyph bottom (y <= 18)
    expect(sampledDark.inkRect).not.toBeNull();
    expect(sampledDark.inkRect!.y + sampledDark.inkRect!.height).toBeLessThanOrEqual(20);

    // 2. Very low-contrast muted gray text on dark background is boosted to >= 4.5:1 readability.
    const lowContrast = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      lowContrast[i * 4] = 32;
      lowContrast[i * 4 + 1] = 36;
      lowContrast[i * 4 + 2] = 44;
      lowContrast[i * 4 + 3] = 255;
    }
    for (let y = 8; y <= 16; y++) {
      for (const x of [12, 13, 24, 25, 36, 37]) {
        const offset = (y * width + x) * 4;
        lowContrast[offset] = 88;
        lowContrast[offset + 1] = 92;
        lowContrast[offset + 2] = 100;
      }
    }
    const boosted = sampleTranslationStyle(
      { width, height, data: lowContrast },
      { x: 4, y: 4, width: 48, height: 20 },
    );
    expect(boosted.textRgb[0]).toBeGreaterThan(130);
  });
  it("全图字号一维聚类将跨区域相近正文统一为同一字号档位，同时保留大标题层次", () => {
    const width = 560;
    const height = 240;
    const data = new Uint8ClampedArray(width * height * 4).fill(250);
    const ctx = {
      font: "",
      textBaseline: "",
      fillStyle: "",
      save: vi.fn(),
      restore: vi.fn(),
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      fillText: vi.fn(),
      measureText(text: string) {
        const px = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 10);
        return {
          width: Array.from(text).length * px,
          actualBoundingBoxAscent: px * 0.8,
          actualBoundingBoxDescent: px * 0.2,
          fontBoundingBoxAscent: px * 0.8,
          fontBoundingBoxDescent: px * 0.2,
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
      const blocks = [
        { text: "Section Heading", x: 16, y: 10, width: 260, height: 34, confidence: 0.98 },
        { text: "Left column item", x: 16, y: 70, width: 160, height: 18, confidence: 0.98 },
        { text: "Right column item", x: 320, y: 140, width: 170, height: 20, confidence: 0.98 },
      ];
      const appearance = buildTranslationAppearance(
        base,
        { engine: "onnx", text: "", blocks },
        [
          { id: 0, text: "章节标题" },
          { id: 1, text: "左侧条目" },
          { id: 2, text: "右侧条目" },
        ],
        undefined,
        1,
        true,
      );
      const [heading, leftItem, rightItem] = appearance.layouts;
      expect(leftItem.fontSize).toBeCloseTo(rightItem.fontSize, 2);
      expect(heading.fontSize).toBeGreaterThan(leftItem.fontSize * 1.3);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("导出固定当前显示背景，之后切回原文不改变已取得的快照", () => {
    const original = { id: "original" } as unknown as HTMLCanvasElement;
    const translated = { canvas: { id: "translated" } } as unknown as Parameters<
      typeof translationExportBackground
    >[1];
    const snapshot = translationExportBackground(original, translated, true);
    expect(snapshot).toBe(translated!.canvas);
    expect(translationExportBackground(original, translated, false)).toBe(original);
    expect(snapshot).toBe(translated!.canvas);
  });
  it("预览与导出共用基线和文字布局，遮罩不扩到相邻区域且不改原图", () => {
    const context = {
      font: "",
      textBaseline: "",
      fillStyle: "",
      measureText: (text: string) => {
        const size = Number(context.font.match(/([\d.]+)px/)?.[1] ?? 10);
        return {
          width: Array.from(text).length * size,
          actualBoundingBoxAscent: size * 0.8,
          actualBoundingBoxDescent: size * 0.2,
          fontBoundingBoxAscent: size * 0.8,
          fontBoundingBoxDescent: size * 0.2,
        };
      },
      drawImage: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      save: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      restore: vi.fn(),
    };
    const canvas = { width: 0, height: 0, getContext: () => context };
    const originalContext = {
      getImageData: () => ({
        width: 240,
        height: 80,
        data: new Uint8ClampedArray(240 * 80 * 4).fill(245),
      }),
      fillRect: vi.fn(),
      fillText: vi.fn(),
    };
    const base = {
      width: 240,
      height: 80,
      getContext: () => originalContext,
    } as unknown as HTMLCanvasElement;
    vi.stubGlobal("document", { createElement: () => canvas });
    try {
      const original = {
        text: "Original",
        engine: "onnx" as const,
        blocks: [{ text: "Original", x: 10, y: 10, width: 160, height: 24, confidence: 1 }],
      };
      const appearance = buildTranslationAppearance(base, original, [{ id: 0, text: "译文" }]);
      const layout = appearance.layouts[0];
      expect(context.fillRect).toHaveBeenCalledWith(10, 10, 160, 24);
      expect(context.textBaseline).toBe("alphabetic");
      expect(context.fillText).toHaveBeenCalledWith(
        layout.lines[0],
        layout.x,
        layout.y + layout.baseline,
      );
      expect(appearance.result.blocks[0]).toMatchObject({
        x: layout.x,
        y: layout.y,
        width: layout.width,
        height: layout.height,
      });
      expect(translationExportBackground(base, appearance, true)).toBe(canvas);
      expect(translationExportBackground(base, appearance, false)).toBe(base);
      expect(originalContext.fillRect).not.toHaveBeenCalled();
      expect(originalContext.fillText).not.toHaveBeenCalled();
      expect(original.blocks[0].text).toBe("Original");
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("同层菜单和横排标签统一字号与颜色，窄按钮和不同颜色状态分别处理", () => {
    const shadowSnapshots: Array<{ color: string; blur: number }> = [];
    const roundRectCalls: number[][] = [];
    const paintedText = new Map<string, { font: string; color: string }>();
    const context = {
      font: "",
      textBaseline: "",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      shadowColor: "transparent",
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      measureText: (text: string) => {
        const size = Number(context.font.match(/([\d.]+)px/)?.[1] ?? 10);
        return {
          width: Array.from(text).length * size,
          actualBoundingBoxAscent: size * (text === "x" ? 0.6 : 0.8),
          actualBoundingBoxDescent: size * 0.2,
          fontBoundingBoxAscent: size * 0.8,
          fontBoundingBoxDescent: size * 0.2,
        };
      },
      drawImage: vi.fn(),
      fillRect: vi.fn(() => {
        if (context.shadowBlur > 0) {
          shadowSnapshots.push({ color: context.shadowColor, blur: context.shadowBlur });
        }
      }),
      roundRect: vi.fn((x: number, y: number, w: number, h: number, r: number) => {
        roundRectCalls.push([x, y, w, h, r]);
      }),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillText: vi.fn((text: string) => {
        paintedText.set(text, { font: context.font, color: context.fillStyle });
      }),
      save: vi.fn(),
      beginPath: vi.fn(),
      rect: vi.fn(),
      clip: vi.fn(),
      restore: vi.fn(() => {
        context.shadowBlur = 0;
        context.shadowColor = "transparent";
      }),
    };
    const canvas = { width: 0, height: 0, getContext: () => context };
    // Dark pixels with an obstacle immediately to the right of the narrow button so right-whitespace expansion cannot fire.
    const width = 260;
    const height = 120;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      data[i * 4] = 30;
      data[i * 4 + 1] = 34;
      data[i * 4 + 2] = 40;
      data[i * 4 + 3] = 255;
    }
    for (let y = 0; y < height; y++) {
      const offset = (y * width + 52) * 4;
      data[offset] = 240;
      data[offset + 1] = 240;
      data[offset + 2] = 240;
    }
    const base = {
      width,
      height,
      getContext: () => ({ getImageData: () => ({ width, height, data }) }),
    } as unknown as HTMLCanvasElement;
    vi.stubGlobal("document", { createElement: () => canvas });
    try {
      const original = {
        text: "Run\nOpen\nSave As",
        engine: "onnx" as const,
        blocks: [
          { text: "Run", x: 20, y: 12, width: 30, height: 20, confidence: 1 },
          { text: "Open", x: 100, y: 12, width: 64, height: 20, confidence: 1 },
          { text: "Save As", x: 100, y: 38, width: 64, height: 20, confidence: 1 },
        ],
      };
      const appearance = buildTranslationAppearance(
        base,
        original,
        [
          { id: 0, text: "运行调试" },
          { id: 1, text: "打开" },
          { id: 2, text: "另存为全部" },
        ],
        undefined,
        1,
      );
      expect(shadowSnapshots.length).toBeGreaterThanOrEqual(3);
      expect(shadowSnapshots[0].blur).toBeGreaterThanOrEqual(1);
      expect(appearance.layouts[0].pill).toBeDefined();
      expect(roundRectCalls.length).toBe(1);
      expect(context.stroke).toHaveBeenCalledTimes(1);
      // Menu siblings [1] and [2] are harmonized to a unified font size.
      expect(appearance.layouts[1].fontSize).toBeCloseTo(appearance.layouts[2].fontSize, 2);
      expect(appearance.layouts[1].fontSize).toBeGreaterThan(appearance.layouts[0].fontSize);

      // Same toolbar style sampled with different ink heights and anti-aliased colors.
      const toolbar = [
        { x: 16, text: "File", inkHeight: 10, color: [228, 228, 228] },
        { x: 60, text: "Settings", inkHeight: 15, color: [240, 240, 240] },
        { x: 104, text: "Help", inkHeight: 13, color: [234, 234, 234] },
        { x: 148, text: "Link", inkHeight: 13, color: [45, 150, 250] },
        { x: 192, text: "Disabled", inkHeight: 13, color: [136, 136, 136] },
        { x: 236, text: "Tip", inkHeight: 6, color: [234, 234, 234] },
      ];
      for (const { x, inkHeight, color } of toolbar) {
        for (let y = 90 - inkHeight; y < 90; y++) {
          // One source block samples as bold despite belonging to the same toolbar.
          const columns = x === 60 ? [4, 5, 6, 7, 12, 13, 14, 20, 21] : [4, 5, 12, 13, 20, 21];
          for (const dx of columns) {
            data.set(color, (y * width + x + dx) * 4);
          }
        }
      }
      const toolbarAppearance = buildTranslationAppearance(
        base,
        {
          text: "File Settings Help Link Disabled Tip",
          engine: "onnx",
          blocks: toolbar.map(({ x, text }) => ({
            text,
            x,
            y: 73,
            width: x === 236 ? 22 : 42,
            height: 20,
            confidence: 1,
          })),
        },
        ["文件", "设置", "帮助", "链接", "禁用", "注"].map((text, id) => ({ id, text })),
      );
      const [file, settings, help, link, disabled, tip] = toolbarAppearance.layouts;
      const baseline = file.y + file.baseline;
      for (const item of [settings, help, link, disabled]) {
        expect(item.fontSize).toBeCloseTo(file.fontSize, 2);
        expect(item.y + item.baseline).toBeCloseTo(baseline, 2);
      }
      expect(file.color).toBe("rgb(234, 234, 234)");
      expect(settings.color).toBe(file.color);
      expect(help.color).toBe(file.color);
      expect(settings.fontWeight).toBe(400);
      expect(link.color).toBe("rgb(45, 150, 250)");
      expect(disabled.color).toBe("rgb(136, 136, 136)");
      expect(tip.fontSize).toBeLessThanOrEqual(6 / 0.92);
      expect(paintedText.get("文件")).toEqual(paintedText.get("设置"));
      expect(paintedText.get("文件")?.color).toBe(file.color);
      expect(translationExportBackground(base, toolbarAppearance, true)).toBe(canvas);

      // A loose OCR box covers the whole button, including its border.
      for (let y = 12; y < 44; y++) {
        for (let x = 80; x < 180; x++) {
          const border = x === 80 || x === 179 || y === 12 || y === 43;
          const label = x >= 110 && x < 140 && x % 4 < 2 && y >= 22 && y < 34;
          data.set(
            border ? [220, 220, 220] : label ? [255, 255, 255] : [40, 80, 120],
            (y * width + x) * 4,
          );
        }
      }
      const button = buildTranslationAppearance(
        base,
        {
          engine: "onnx",
          text: "Open",
          blocks: [{ x: 80, y: 12, width: 100, height: 32, confidence: 0.7, text: "Open" }],
        },
        [{ id: 0, text: "打开" }],
        undefined,
        1,
        true,
      );
      expect(button.layouts[0].fontSize).toBeCloseTo((12 * (0.6 + 0.8)) / 2, 2);
      expect(button.layouts[0].color).toBe("rgb(255, 255, 255)");
      expect(context.fillRect).toHaveBeenCalledWith(112, 22, 26, 12);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("复杂花纹/高色差背景自动降级为圆角半透明底板与高对比度文字", () => {
    const width = 80;
    const height = 40;
    const busy = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        const bright = ((x >> 2) + (y >> 2)) % 2 === 0;
        busy[offset] = bright ? 210 : 35;
        busy[offset + 1] = bright ? 80 : 120;
        busy[offset + 2] = bright ? 40 : 190;
        busy[offset + 3] = 255;
      }
    }
    const sampled = sampleTranslationStyle(
      { width, height, data: busy },
      { x: 10, y: 10, width: 60, height: 20 },
    );
    expect(sampled.complexBackground).toBe(true);
    expect(sampled.background.startsWith("rgba(")).toBe(true);
    expect(["#ffffff", "#171717"]).toContain(sampled.color);
    expect(sampled.gradient).toBeNull();
  });
});
