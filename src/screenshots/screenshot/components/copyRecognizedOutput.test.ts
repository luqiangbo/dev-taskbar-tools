import { expect, it, vi } from "vitest";
import { copyRecognizedOutput } from "./copyRecognizedOutput";

it("Markdown 预设按版面格式化，普通 OCR 保留纯文本", async () => {
  const result = {
    text: "• 完成",
    blocks: [{ text: "• 完成", x: 0, y: 0, width: 60, height: 16, confidence: 1 }],
  };
  const copy = vi.fn().mockResolvedValue(true);
  expect(await copyRecognizedOutput(result, true, copy)).toBe("- 完成");
  expect(copy).toHaveBeenLastCalledWith("- 完成");
  expect(await copyRecognizedOutput(result, false, copy)).toBe("• 完成");
});

it("剪贴板拒绝时报告识别已完成；空结果不会写入", async () => {
  const copy = vi.fn().mockResolvedValue(false);
  await expect(copyRecognizedOutput({ text: "结果", blocks: [] }, true, copy)).rejects.toThrow(
    "识别已完成",
  );
  await expect(copyRecognizedOutput({ text: " ", blocks: [] }, true, copy)).rejects.toThrow(
    "未识别到文字",
  );
  expect(copy).toHaveBeenCalledTimes(1);
});
