import { describe, expect, it, vi } from "vitest";
import {
  GLOSSARY_PRESETS,
  glossaryDraftValidation,
  mergeGlossaryPreset,
  parseGlossaryLines,
  removeGlossaryEntry,
  saveGlossaryDraft,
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

  it("批量草稿能指出重复原文、无效行和超过 100 条的输入", () => {
    const raw = Array.from({length: 101}, (_, i) => "Term" + i + " = 译文").join("\n");
    const result = parseGlossaryLines(raw + "\nterm1 = 重复\n未完成");
    expect(result.overflow).toBe(true);
    expect(result.duplicateLines).toEqual([102]);
    expect(result.invalidLines).toEqual([103]);
    expect(result.lineNumbers[0]).toBe(1);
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

  it("空术语表允许打开与保存，超 4000 字符或保存失败时返回错误并保留原草稿", async () => {
    expect(glossaryDraftValidation("").message).toBe("");

    const tooLong = `Term = ${"译".repeat(4000)}`;
    expect(glossaryDraftValidation(tooLong).message).toContain("4,000 字符");
    const blockedSave = vi.fn();
    expect(await saveGlossaryDraft(tooLong, blockedSave)).toEqual({
      ok: false,
      error: "术语表超过 4,000 字符",
    });
    expect(blockedSave).not.toHaveBeenCalled();

    const failingSave = vi.fn().mockRejectedValue(new Error("磁盘写入失败"));
    const draft = "Worktree = 工作树";
    expect(await saveGlossaryDraft(draft, failingSave)).toEqual({
      ok: false,
      error: "磁盘写入失败",
    });
    expect(failingSave).toHaveBeenCalledWith(draft);
  });
});
