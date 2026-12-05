import type { OcrResult } from "../../../api/screenshotTypes";
import { ocrResultToMarkdown } from "./ocrToMarkdown";

export async function copyRecognizedOutput(
  result: Pick<OcrResult, "text" | "blocks">,
  markdown: boolean,
  copy: (text: string) => Promise<boolean>,
) {
  const text = markdown ? ocrResultToMarkdown(result) : result.text;
  if (!text.trim()) throw new Error("未识别到文字。");
  try {
    if (!(await copy(text))) throw new Error("剪贴板未接受文字");
  } catch (error) {
    throw new Error(`识别已完成，${markdown ? "Markdown" : "文字"}复制失败：${String(error)}`);
  }
  return text;
}
