import { describe, expect, it } from "vitest";
import { ocrResultToMarkdown } from "./ocrToMarkdown";

describe("截图 OCR 转 Markdown", () => {
  it("将大字号行转为标题、对齐多列转为表格、列表符号规范化并包裹代码块", () => {
    const md = ocrResultToMarkdown({
      text: "",
      blocks: [
        { text: "系统指标总览", x: 10, y: 10, width: 180, height: 32, confidence: 0.99 },
        { text: "指标", x: 10, y: 60, width: 60, height: 16, confidence: 0.99 },
        { text: "数值", x: 120, y: 60, width: 60, height: 16, confidence: 0.99 },
        { text: "GPU", x: 10, y: 86, width: 60, height: 16, confidence: 0.99 },
        { text: "42%", x: 120, y: 86, width: 60, height: 16, confidence: 0.99 },
        { text: "• 支持离线运行", x: 10, y: 120, width: 140, height: 16, confidence: 0.99 },
        { text: "pub fn main() {", x: 10, y: 150, width: 160, height: 16, confidence: 0.99 },
        { text: "println!(\"ok\");", x: 20, y: 172, width: 140, height: 16, confidence: 0.99 },
      ],
    });
    expect(md).toContain("# 系统指标总览");
    expect(md).toContain("| 指标 | 数值 |");
    expect(md).toContain("| --- | --- |");
    expect(md).toContain("| GPU | 42% |");
    expect(md).toContain("- 支持离线运行");
    expect(md).toContain("```\npub fn main() {\nprintln!(\"ok\");\n```");
  });
});
