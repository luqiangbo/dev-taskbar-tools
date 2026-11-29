import { describe, expect, it } from "vitest";
import {
  isChineseTranslationTarget,
  lookupUiGlossaryTerm,
  partitionGlossaryBlocks,
} from "./translationGlossary";

describe("软件 UI 常见术语本地词典", () => {
  it("准确修正孤立英文软件菜单词并保留省略号与冒号", () => {
    expect(lookupUiGlossaryTerm("View", "zh")).toBe("视图");
    expect(lookupUiGlossaryTerm("Run", "zh")).toBe("运行");
    expect(lookupUiGlossaryTerm("Window", "zh-CN")).toBe("窗口");
    expect(lookupUiGlossaryTerm("Commit", "zh-Hans")).toBe("提交");
    expect(lookupUiGlossaryTerm("Save As...", "zh")).toBe("另存为…");
    expect(lookupUiGlossaryTerm("Settings:", "zh")).toBe("设置：");
    expect(lookupUiGlossaryTerm("  Keyboard   Shortcuts ", "zh")).toBe("键盘快捷方式");
  });

  it("非中文目标或普通长句不命中词典", () => {
    expect(isChineseTranslationTarget("en")).toBe(false);
    expect(lookupUiGlossaryTerm("View", "en")).toBeNull();
    expect(lookupUiGlossaryTerm("Run this command in your workspace", "zh")).toBeNull();
  });

  it("按命中情况拆分本地直出块与远程待翻译块", () => {
    const { resolved, pending } = partitionGlossaryBlocks(
      [
        { id: 0, text: "File" },
        { id: 1, text: "Custom documentation sentence" },
        { id: 2, text: "Preferences..." },
      ],
      "zh",
    );
    expect(resolved).toEqual([
      { id: 0, text: "文件" },
      { id: 2, text: "首选项…" },
    ]);
    expect(pending).toEqual([{ id: 1, text: "Custom documentation sentence" }]);
  });
});
