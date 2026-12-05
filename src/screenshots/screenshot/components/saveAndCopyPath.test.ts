import { expect, it, vi } from "vitest";
import { saveAndCopyPath } from "./saveAndCopyPath";

it("复制失败后保留 PNG 的路径，重试仅复制一次现有文件", async () => {
  const session = { path: null as string | null };
  const save = vi.fn().mockResolvedValue("D:/screen.png");
  const copy = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await expect(saveAndCopyPath(session, save, copy, () => true)).rejects.toThrow("PNG 已保存");
  expect(await saveAndCopyPath(session, save, copy, () => true)).toBe("D:/screen.png");
  expect(save).toHaveBeenCalledTimes(1);
  expect(copy).toHaveBeenLastCalledWith("D:/screen.png");
});

it("保存完成后已离开该次截图时不会覆盖剪贴板", async () => {
  let current = true;
  const copy = vi.fn();
  await expect(
    saveAndCopyPath(
      { path: null },
      async () => {
        current = false;
        return "D:/screen.png";
      },
      copy,
      () => current,
    ),
  ).resolves.toBe(null);
  expect(copy).not.toHaveBeenCalled();
});
