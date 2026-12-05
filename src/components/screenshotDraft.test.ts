import { expect, it } from "vitest";
import { parseDraft } from "./screenshotDraft";
it("重开草稿保留对象和嵌入图片，拒绝损坏版本", () => {
  const draft = { version: 1, elements: [{ id: "arrow", type: "arrow" }], files: {} };
  expect(parseDraft(new TextEncoder().encode(JSON.stringify(draft)))).toEqual(draft);
  expect(() => parseDraft(new TextEncoder().encode('{"version":2}'))).toThrow();
});

// 覆盖二进制上传与原生保存的编排边界，真实磁盘事务由 Rust 测试覆盖。
it("保存失败后释放两个临时二进制对象并保留失败反馈", async () => {
  const { vi } = await import("vitest");
  const ipc = await import("../api/ipc");
  const invoke = vi.spyOn(ipc, "invokeCommand");
  invoke.mockImplementation(async (command) => {
    if (command === "upload_image") return "temp-image" as never;
    if (command === "create_screenshot_draft") throw new Error("磁盘已满");
    return undefined as never;
  });
  const { saveDraft } = await import("./screenshotDraft");
  await expect(saveDraft(new Uint8Array([1]), new Uint8Array([2]))).rejects.toThrow("磁盘已满");
  expect(invoke.mock.calls.filter(([command]) => command === "release_image")).toHaveLength(2);
  invoke.mockRestore();
});
