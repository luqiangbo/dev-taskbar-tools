import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import { invokeCommand } from "../api/ipc";
export interface ScreenshotDraft {
  version: 1;
  elements: readonly ExcalidrawElement[];
  files: BinaryFiles;
}
export function parseDraft(bytes: Uint8Array): ScreenshotDraft {
  const draft = JSON.parse(new TextDecoder().decode(bytes));
  if (
    draft.version !== 1 ||
    !Array.isArray(draft.elements) ||
    !draft.files ||
    typeof draft.files !== "object"
  ) {
    throw new Error("截图草稿格式损坏或版本不受支持");
  }
  return draft;
}
export async function saveDraft(png: Uint8Array, draft: Uint8Array) {
  const ids: string[] = [];
  try {
    ids.push(await invokeCommand("upload_image", png));
    ids.push(await invokeCommand("upload_image", draft));
    return await invokeCommand("create_screenshot_draft", {
      resultImageId: ids[0],
      draftImageId: ids[1],
    });
  } finally {
    await Promise.all(ids.map((id) => invokeCommand("release_image", { imageId: id })));
  }
}
