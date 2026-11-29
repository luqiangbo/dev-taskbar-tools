import { describe, expect, it } from "vitest";
import {
  fitTranslationText,
  groupTranslationText,
  layoutTranslationText,
  wrapTranslationText,
} from "./translationTextLayout";

const measure = (text: string, size: number) => Array.from(text).length * size;
const rect = { x: 10, y: 20, width: 240, height: 24 };

describe("贴近原文的译文排版", () => {
  it("短译文贴近原文字号且不因留白放大，保留标题正文层次", () => {
    const body = layoutTranslationText("Original text", "译文", rect, measure);
    const title = layoutTranslationText("Title", "标题", { ...rect, height: 48 }, measure);
    const source = fitTranslationText("Original text", rect.width, rect.height, measure);
    expect(body.fontSize).toBeLessThanOrEqual(source.fontSize);
    expect(body.fontSize).toBeGreaterThanOrEqual(source.fontSize * 0.95);
    expect(title.fontSize).toBeGreaterThan(body.fontSize);
    expect(body.lineHeight).toBeCloseTo(body.fontSize * 1.25);
    expect(body.y + body.height / 2).toBeCloseTo(rect.y + rect.height / 2);
  });
  it("提供墨迹框时按原字左边界与视觉垂直中心对齐，居中原文保持居中", () => {
    const leftAligned = layoutTranslationText(
      "Settings",
      "设置",
      { x: 10, y: 20, width: 140, height: 24 },
      measure,
      undefined,
      { inkRect: { x: 14, y: 24, width: 60, height: 14 }, fontWeight: 600 },
    );
    expect(leftAligned.x).toBe(14);
    expect(leftAligned.fontWeight).toBe(600);
    expect(leftAligned.fontSize).toBeCloseTo(14 / 0.92, 1);
    const glyphCenter =
      leftAligned.y +
      leftAligned.baseline -
      (leftAligned.fontSize * 0.8 - leftAligned.fontSize * 0.2) / 2;
    expect(glyphCenter).toBeCloseTo(24 + 14 / 2, 1);

    const centered = layoutTranslationText(
      "OK",
      "确定",
      { x: 0, y: 0, width: 120, height: 32 },
      measure,
      undefined,
      { inkRect: { x: 45, y: 8, width: 30, height: 16 }, fontWeight: 400 },
    );
    const lineWidth = measure(centered.lines[0], centered.fontSize);
    expect(centered.x + lineWidth / 2).toBeCloseTo(60, 1);
  });
  it("窄菜单标签在右侧有安全空白时可扩宽保字号，合并段落保持原行字号不放大", () => {
    const tight = layoutTranslationText(
      "Edit",
      "编辑菜单项",
      { x: 10, y: 10, width: 48, height: 20 },
      measure,
    );
    const expanded = layoutTranslationText(
      "Edit",
      "编辑菜单项",
      { x: 10, y: 10, width: 48, height: 20 },
      measure,
      undefined,
      { extraRightWidth: 60 },
    );
    expect(expanded.fontSize).toBeGreaterThan(tight.fontSize);
    expect(expanded.width).toBeGreaterThan(48);

    const paragraph = layoutTranslationText(
      "This is a long wrapped English paragraph spanning four lines of text.",
      "这是一段合并后更紧凑的中文译文。",
      { x: 20, y: 20, width: 320, height: 96 },
      measure,
      undefined,
      { isParagraph: true, sourceLineHeight: 18 },
    );
    expect(paragraph.fontSize).toBeLessThanOrEqual(18);
    expect(paragraph.y).toBe(20);
  });
  it("多行靠上、长译文完整容纳，显式空行保留", () => {
    const text = "第一行\n\n第二行较长的文字";
    const layout = layoutTranslationText(
      "Source",
      text,
      { ...rect, width: 80, height: 60 },
      measure,
    );
    expect(layout.lines).toContain("");
    expect(layout.lines.join("")).toBe(text.replace(/\n/g, ""));
    expect(layout.y).toBeLessThan(rect.y + 5);
    expect(layout.x + layout.width).toBeLessThanOrEqual(rect.x + 80);
    expect(layout.y + layout.height).toBeLessThanOrEqual(rect.y + 60);
    expect(layout.lines.every((line) => measure(line, layout.fontSize) <= layout.width)).toBe(true);
  });
  it("英文优先保留单词，仅拆超长词，不丢失空格", () => {
    expect(wrapTranslationText("hello world", 6, 1, measure)).toEqual(["hello ", "world"]);
    expect(wrapTranslationText("hello world", 5, 1, measure)).toEqual(["hello ", "world"]);
    expect(wrapTranslationText("abcdefgh", 3, 1, measure)).toEqual(["abc", "def", "gh"]);
  });
  it("中文括号不落行尾，结束标点不落行首", () => {
    const lines = wrapTranslationText("甲乙（中文），丙丁。", 4, 1, measure);
    expect(lines.join("")).toBe("甲乙（中文），丙丁。");
    expect(lines.every((line) => !/^[，。）、]/u.test(line) && !/[（「]$/u.test(line))).toBe(true);
  });
  it("不拆开组合字符、旗帜和 ZWJ 表情", () => {
    const text = "e\u0301👨‍👩‍👧‍👦🇨🇳";
    const lines = wrapTranslationText(
      text,
      1,
      1,
      (value) => (value.match(/e\u0301|👨‍👩‍👧‍👦|🇨🇳/gu) ?? []).length,
    );
    expect(lines).toEqual(["e\u0301", "👨‍👩‍👧‍👦", "🇨🇳"]);
  });
  it("高 DPI 下坐标、字号和内边距同比缩放", () => {
    const normal = layoutTranslationText("Original", "中文译文", rect, measure);
    const scaled = layoutTranslationText(
      "Original",
      "中文译文",
      { x: 20, y: 40, width: 480, height: 48 },
      measure,
    );
    expect(scaled.lines).toEqual(normal.lines);
    for (const key of [
      "x",
      "y",
      "width",
      "height",
      "fontSize",
      "lineHeight",
      "baseline",
      "selectionOffsetY",
    ] as const)
      expect(scaled[key]).toBeCloseTo(normal[key] * 2);
  });
  it("基线限制在行框内，选字层使用同一基线偏移", () => {
    const layout = layoutTranslationText("Source", "译文", rect, measure, (_text, size) => ({
      ascent: size * 0.8,
      descent: size * 0.2,
      fontAscent: size,
      fontDescent: size * 0.4,
    }));
    expect(layout.baseline).toBeGreaterThanOrEqual(layout.fontSize * 0.8);
    expect(layout.baseline + layout.fontSize * 0.2).toBeLessThanOrEqual(layout.lineHeight);
    const naturalBaseline = (layout.lineHeight - layout.fontSize * 1.4) / 2 + layout.fontSize;
    expect(naturalBaseline + layout.selectionOffsetY).toBeCloseTo(layout.baseline);
  });
  it("同层菜单、横排标签和正文分别分组，并保留大标题的层次", () => {
    const entries = [
      {
        id: "title",
        rect: { x: 16, y: 8, width: 220, height: 36 },
        lineHeight: 36,
        isParagraph: false,
      },
      {
        id: "file",
        rect: { x: 16, y: 56, width: 48, height: 20 },
        lineHeight: 20,
        isParagraph: false,
      },
      {
        id: "edit",
        rect: { x: 74, y: 57, width: 48, height: 19 },
        lineHeight: 19,
        isParagraph: false,
      },
      {
        id: "help",
        rect: { x: 132, y: 56, width: 48, height: 20 },
        lineHeight: 20,
        isParagraph: false,
      },
      {
        id: "caption",
        rect: { x: 186, y: 58, width: 44, height: 16 },
        lineHeight: 16,
        isParagraph: false,
      },
      {
        id: "body1",
        rect: { x: 16, y: 90, width: 220, height: 42 },
        lineHeight: 20,
        isParagraph: true,
      },
      {
        id: "body2",
        rect: { x: 16, y: 148, width: 180, height: 63 },
        lineHeight: 21,
        isParagraph: true,
      },
      {
        id: "open",
        rect: { x: 275, y: 56, width: 70, height: 20 },
        lineHeight: 20,
        isParagraph: false,
      },
      {
        id: "save",
        rect: { x: 275, y: 84, width: 98, height: 20 },
        lineHeight: 20,
        isParagraph: false,
      },
    ];
    expect(groupTranslationText(entries).map((group) => group.map(({ id }) => id))).toEqual([
      ["title"],
      ["file", "edit", "help"],
      ["caption"],
      ["body1", "body2"],
      ["open", "save"],
    ]);
  });

  it("共享目标字号可以调大逐块估小的中文译文", () => {
    const inkRect = { x: 10, y: 24, width: 44, height: 9 };
    const alone = layoutTranslationText("File", "文件", rect, measure, undefined, { inkRect });
    const grouped = layoutTranslationText("File", "文件", rect, measure, undefined, {
      inkRect,
      targetFontSize: 17,
    });
    expect(alone.fontSize).toBeLessThan(17);
    expect(grouped.fontSize).toBe(17);
  });
  it.each([1, 2])("窄小字的译文不大于原字号，缩放系数 %i", (scale) => {
    const layout = layoutTranslationText(
      "Tip",
      "补充说明",
      { x: 10 * scale, y: 12 * scale, width: 13 * scale, height: 16 * scale },
      measure,
      undefined,
      {
        inkRect: { x: 11 * scale, y: 16 * scale, width: 12 * scale, height: 6 * scale },
        minReadableFontSize: 10.5 * scale,
        pillStyle: { background: "#fafafa", border: "#ddd" },
      },
    );
    expect(layout.fontSize).toBeLessThanOrEqual((6 / 0.92) * scale);
    expect(layout.pill).toBeUndefined();
  });

  it("极窄按钮译文触发最小可读字号保护并生成不越界的圆角底衬", () => {
    const layout = layoutTranslationText(
      "Run",
      "运行调试",
      { x: 10, y: 12, width: 28, height: 20 },
      measure,
      undefined,
      {
        minReadableFontSize: 11,
        canvasBounds: { width: 200, height: 80 },
        pillStyle: { background: "rgba(30, 30, 30, 0.94)", border: "rgba(255, 255, 255, 0.24)" },
      },
    );
    expect(layout.fontSize).toBeGreaterThanOrEqual(10.9);
    expect(layout.pill).toBeDefined();
    expect(layout.pill!.x).toBeGreaterThanOrEqual(2);
    expect(layout.pill!.x + layout.pill!.width).toBeLessThanOrEqual(198);
    expect(layout.pill!.background).toBe("rgba(30, 30, 30, 0.94)");
  });
});
