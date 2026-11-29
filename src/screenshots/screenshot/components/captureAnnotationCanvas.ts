import { exportToCanvas, getCommonBounds } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { readTextOutline } from "./textTypes";

/** Render screen-anchored annotations into the current crop, clipping outside objects. */
export async function captureAnnotationCanvas(
  api: ExcalidrawImperativeAPI,
  base: HTMLCanvasElement,
  x: number,
  y: number,
) {
  const canvas = document.createElement("canvas");
  canvas.width = base.width;
  canvas.height = base.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("标注合成画布不可用");
  const elements = api.getSceneElements().filter((element) => !element.locked);
  if (!elements.length) return canvas;
  const bounds = getCommonBounds(elements);
  const exportPadding = elements.reduce(
    (padding, element) =>
      element.type === "text"
        ? Math.max(padding, Math.ceil(readTextOutline(element.customData).width / 2))
        : padding,
    0,
  );
  const annotations = await exportToCanvas({
    elements,
    files: api.getFiles(),
    appState: {
      ...api.getAppState(),
      exportBackground: false,
      exportWithDarkMode: false,
      exportScale: 1,
    },
    exportPadding,
  });
  ctx.drawImage(annotations, bounds[0] - x - exportPadding, bounds[1] - y - exportPadding);
  return canvas;
}
