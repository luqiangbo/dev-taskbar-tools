import { describe, expect, it } from "vitest";
import { joinParagraphTexts, mergeTranslationParagraphs } from "./translationParagraphs";
import type { OcrTextBlock } from "../../../api/screenshotTypes";

const block = (
  text: string,
  x: number,
  y: number,
  width: number,
  height = 18,
): OcrTextBlock => ({
  text,
  x,
  y,
  width,
  height,
  confidence: 0.96,
});

describe("英文文档自然段合并与软件菜单隔离", () => {
  it("将英文文档中连续折行的自然段合并为完整句子，并处理连字符断词", () => {
    const paragraphs = mergeTranslationParagraphs([
      block("This setting controls how the appli-", 20, 10, 320, 18),
      block("cation behaves when you minimize the", 20, 34, 310, 18),
      block("window to the system tray.", 20, 58, 220, 18),
      block("Another paragraph starts right after.", 20, 106, 300, 18),
    ]);
    expect(paragraphs).toHaveLength(2);
    expect(paragraphs[0].text).toBe(
      "This setting controls how the application behaves when you minimize the window to the system tray.",
    );
    expect(paragraphs[0].isMultiLine).toBe(true);
    expect(paragraphs[0].memberRects).toHaveLength(3);
    expect(paragraphs[0].rect).toEqual({ x: 20, y: 10, width: 320, height: 66 });
    expect(paragraphs[1].text).toBe("Another paragraph starts right after.");
    expect(paragraphs[1].isMultiLine).toBe(false);
  });

  it("软件英文菜单项与带快捷键的多列行保持各自独立，不误合并", () => {
    const paragraphs = mergeTranslationParagraphs([
      block("New File", 16, 10, 80, 16),
      block("Ctrl+N", 160, 10, 52, 16),
      block("Open Folder...", 16, 34, 110, 16),
      block("Preferences", 16, 58, 92, 16),
      block("Exit", 16, 82, 40, 16),
    ]);
    expect(paragraphs.map((item) => item.text)).toEqual([
      "New File",
      "Ctrl+N",
      "Open Folder...",
      "Preferences",
      "Exit",
    ]);
  });

  it("列表项与标题不会错误并入相邻段落", () => {
    const paragraphs = mergeTranslationParagraphs([
      block("Configuration Guide", 20, 10, 240, 28),
      block("Follow these steps to configure the local", 20, 48, 300, 16),
      block("translation workflow quickly.", 20, 68, 210, 16),
      block("1. Enter your App ID in settings", 20, 92, 260, 16),
      block("2. Click translate on any screenshot", 20, 114, 270, 16),
    ]);
    expect(paragraphs.map((item) => item.text)).toEqual([
      "Configuration Guide",
      "Follow these steps to configure the local translation workflow quickly.",
      "1. Enter your App ID in settings",
      "2. Click translate on any screenshot",
    ]);
  });

  it("中英文换行拼接规则正确处理空格与汉字衔接，且单词短标签不误合并", () => {
    expect(joinParagraphTexts(["中文第一行", "中文第二行"])).toBe("中文第一行中文第二行");
    expect(joinParagraphTexts(["First line", "second line"])).toBe("First line second line");
    const labels = mergeTranslationParagraphs([
      block("Save", 10, 10, 60, 18),
      block("cancel", 10, 32, 60, 18),
    ]);
    expect(labels.map((item) => item.text)).toEqual(["Save", "cancel"]);
  });

  it("GitHub Checklist 多条清单行（含或不含左侧复选框像素）保持逐行独立，不强行合并成一段", () => {
    const checklist = [
      block("I have read the contribution guidelines", 60, 20, 290, 18),
      block("The tool is AI-related and useful for developers", 60, 46, 360, 18),
      block("I have added a short, clear description of the tool", 60, 72, 370, 18),
      block("The link is not a duplicate of an existing one", 60, 98, 330, 18),
      block("The title of the link is properly capitalized", 60, 124, 320, 18),
      block("The link follows the Awesome ...", 60, 150, 250, 18),
    ];
    const withoutPixels = mergeTranslationParagraphs(checklist);
    expect(withoutPixels).toHaveLength(6);
    expect(withoutPixels.every((item) => !item.isMultiLine)).toBe(true);

    // Even if OCR returns all-lowercase or merged words, visible left-gutter checkbox icons keep rows split.
    const width = 460;
    const height = 200;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      data[i * 4] = 32;
      data[i * 4 + 1] = 36;
      data[i * 4 + 2] = 44;
      data[i * 4 + 3] = 255;
    }
    for (const row of checklist) {
      for (let y = row.y + 3; y < row.y + row.height - 3; y++) {
        for (let x = 36; x <= 48; x++) {
          const offset = (y * width + x) * 4;
          data[offset] = 140;
          data[offset + 1] = 150;
          data[offset + 2] = 165;
        }
      }
    }
    const lowercased = checklist.map((item) => ({ ...item, text: item.text.toLowerCase() }));
    const withCheckboxes = mergeTranslationParagraphs(lowercased, { width, height, data });
    expect(withCheckboxes).toHaveLength(6);
  });

  it("GitHub Release 变更日志列表（含圆点符号或左侧 4px 小圆点像素）保持逐行独立，不合并错位", () => {
    const withBulletText = [
      block("• feat(allowlist): exclude C and C++ test and benchmark paths (#2081)", 40, 20, 480, 18),
      block("• feat(i18n): add Vietnamese (vi-VN) translation (#2035)", 40, 44, 380, 18),
      block("• feat(skills): review GitHub PRs from pinned snapshots (#2038)", 40, 68, 420, 18),
      block("• feat(session): persist retry reports in session end (#1083)", 40, 92, 400, 18),
    ];
    const parsedFromText = mergeTranslationParagraphs(withBulletText);
    expect(parsedFromText).toHaveLength(4);
    expect(parsedFromText.every((p) => !p.isMultiLine)).toBe(true);
    expect(parsedFromText[0].text).toBe(
      "feat(allowlist): exclude C and C++ test and benchmark paths (#2081)",
    );

    // Even when OCR omits the `•` symbol and only a small 4x4px bullet dot exists in the left gutter:
    const width = 560;
    const height = 130;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < width * height; i++) {
      data[i * 4] = 24;
      data[i * 4 + 1] = 28;
      data[i * 4 + 2] = 36;
      data[i * 4 + 3] = 255;
    }
    const plainLines = [
      block("fix(tool): preserve binary matches in code_search (#2046)", 48, 20, 410, 18),
      block("fix(config): validate and trim llm.url wherever it is written (#2039)", 48, 44, 420, 18),
    ];
    for (const row of plainLines) {
      for (let y = row.y + 7; y <= row.y + 10; y++) {
        for (let x = 32; x <= 35; x++) {
          const offset = (y * width + x) * 4;
          data[offset] = 220;
          data[offset + 1] = 224;
          data[offset + 2] = 230;
        }
      }
    }
    const parsedFromDots = mergeTranslationParagraphs(plainLines, { width, height, data });
    expect(parsedFromDots).toHaveLength(2);
    expect(parsedFromDots.every((p) => !p.isMultiLine)).toBe(true);
  });
});
