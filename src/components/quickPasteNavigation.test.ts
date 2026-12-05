import { describe, expect, it } from "vitest";
import { nextPasteIndex } from "./quickPasteNavigation";

describe("快速粘贴浮窗键盘选择", () => {
  it("上下键停在首尾，空结果无法选中", () => {
    expect(nextPasteIndex(0, 1, 3)).toBe(1);
    expect(nextPasteIndex(2, 1, 3)).toBe(2);
    expect(nextPasteIndex(0, -1, 3)).toBe(0);
    expect(nextPasteIndex(0, 1, 0)).toBe(-1);
  });
});
