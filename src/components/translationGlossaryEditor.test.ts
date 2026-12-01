import { describe, expect, it } from "vitest";
import {
  GLOSSARY_PRESETS,
  mergeGlossaryPreset,
  parseGlossaryLines,
  removeGlossaryEntry,
  serializeGlossaryEntries,
  upsertGlossaryEntry,
} from "./translationGlossaryEditor";

describe("自定义术语表结构化解析与编辑", () => {
  it("解析多种分隔符、忽略注释与空行，并标出未识别行号", () => {
    const raw = [
      "# 注释",
      "Worktree = 工作树",
      "无效行没有分隔符",
      "Commit -> 提交",
      "PR → 拉取请求",
      "worktree = 新工作树",
    ].join("\n");
    const parsed = parseGlossaryLines(raw);
    expect(parsed.invalidLines).toEqual([3]);
    expect(parsed.entries).toEqual([
      { source: "worktree", target: "新工作树" },
      { source: "Commit", target: "提交" },
      { source: "PR", target: "拉取请求" },
    ]);
  });

  it("支持新增、覆盖更新、删除与合并模板（不覆盖已有自定义译法）", () => {
    let list = upsertGlossaryEntry([], "Worktree", "我的工作树");
    list = upsertGlossaryEntry(list, "Token", "令牌");
    expect(list).toHaveLength(2);

    const merged = mergeGlossaryPreset(list, GLOSSARY_PRESETS[0].entries);
    expect(merged.find((e) => e.source === "Worktree")?.target).toBe("我的工作树");
    expect(merged.some((e) => e.source === "Commit")).toBe(true);

    const removed = removeGlossaryEntry(merged, "Token");
    expect(removed.some((e) => e.source === "Token")).toBe(false);
    expect(serializeGlossaryEntries(removed.slice(0, 2))).toBe(
      "Worktree = 我的工作树\nCommit = 提交",
    );
  });
});
